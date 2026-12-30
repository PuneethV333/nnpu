import { PrismaService } from '@/prisma/prisma.service';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { LoginDto } from './dto/login.dto';
import * as bcrypt from 'bcrypt';
import { JwtPayload } from './types/jwt-payload.type';
import { AuthRedisService, ProfileRedisService } from '@/redis/redis.service';
import { randomBytes, randomUUID } from 'crypto';
import { changePasswordDto } from './dto/change-password.dto';
import { LoggerService } from '@/logger/logger.service';
import { addDays } from 'date-fns';
import { Role } from '@/generated/prisma';
import { login } from './types/get-me.type';
import { refreshDto } from './dto/refresh.dto';
import { assertSectionAccess } from '@/common/utils/section-students.util';
import {
  authIdFromRef,
  resolveAuthIdentity,
} from '@/common/utils/auth-identity.util';
import type { UserRef } from './types/auth-user.type';
import { resolveCurrentAcademicYearId } from '@/common/utils/academic-year.util';
import { studentSubjectNames } from '@/common/utils/student-subjects.util';

/**
 * A real bcrypt hash of a value nobody knows. Compared against on the
 * "unknown auth id" path so every failed login costs the same wall-clock time.
 */
const DUMMY_PASSWORD_HASH =
  '$2b$10$cCLaVdzsJrEZFTp5ftMRTO.06B5ppQsmtcs3GOan0qD3WrNEfsEwq';

/** Deliberately identical for every failure mode — see login(). */
const INVALID_CREDENTIALS = 'Invalid auth id or password';
const INVALID_REFRESH = 'Invalid refresh token';

const LOGIN_MAX_FAILURES = 5;
const LOGIN_LOCK_SECONDS = 300;

const loginFailureKey = (authId: string, ip: string): string =>
  `login:fail:${authId}:${ip}`;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly authRedis: AuthRedisService,
    private readonly profileRedis: ProfileRedisService,
    private readonly logger: LoggerService,
  ) {}

  private async issueTokens(
    authId: string,
    role: Role,
    tokenVersion: number,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: JwtPayload = {
      authId,
      role,
      jti: randomUUID(),
      tokenVersion,
    };

    const accessToken = await this.jwtService.signAsync(payload);
    const tokenId = randomUUID();
    const tokenSecret = randomBytes(64).toString('hex');
    const refreshToken = `${tokenId}.${tokenSecret}`;
    const tokenHash = await bcrypt.hash(tokenSecret, 10);

    await this.prisma.refreshToken.create({
      data: {
        tokenId,
        tokenHash,
        authId,
        tokenVersion,
        expiresAt: addDays(new Date(), 30),
      },
    });

    return { accessToken, refreshToken };
  }

  async login(dto: LoginDto, ip = 'unknown'): Promise<login> {
    this.logger.log('[auth]');

    // The login id is case-insensitive end to end.
    //
    // It is *stored* in a canonical mixed case — the stream/combination/
    // language/session codes are upper-cased when the id is built so every id
    // reads uniformly (`nnpu1SB26KA018`) — but nobody types it that way. The
    // credential email, an ID card and a person's own memory will each produce
    // a lowercase id, and the exact match turned all of those into a bare
    // "invalid auth id or password" with no hint that only the case was wrong.
    //
    // Trimmed too: this gets pasted from a mail or a spreadsheet far more often
    // than it is typed, and a trailing space was equally fatal.
    const submittedId = dto.authId.trim();
    // Lower-cased for the lockout key only. `NNPU...` and `nnpu...` must share
    // one counter — keying it on the submitted casing would let an attacker
    // reset the attempt budget by toggling case.
    const throttleKey = submittedId.toLowerCase();
    const clientIp = ip?.trim() || 'unknown';

    await this.assertLoginNotLocked(throttleKey, clientIp);

    // `findFirst`, not `findUnique`: the generated unique input takes a plain
    // string and exposes no `mode`, so a case-insensitive match cannot go
    // through the unique index. `Auth` holds one row per person, so the scan is
    // not a concern at this size — and the alternative, lower-casing the stored
    // values, would mean a migration plus a redesign of the ids that are
    // deliberately upper-cased to stay uniformly readable.
    const auth = await this.prisma.auth.findFirst({
      where: { authId: { equals: submittedId, mode: 'insensitive' } },
      include: { user: true },
    });

    // Always pay the bcrypt cost, even when the auth id does not exist. The
    // miss path used to return immediately, so response time alone revealed
    // which auth ids were real.
    const storedHash = auth?.password ?? DUMMY_PASSWORD_HASH;
    const passwordMatches = await bcrypt.compare(dto.password, storedHash);

    // One message for all three failures. Deactivating an account used to be
    // announced to whoever guessed its auth id.
    if (!auth || !passwordMatches || !auth.user.isActive) {
      await this.recordLoginFailure(throttleKey, clientIp);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    await this.clearLoginFailures(throttleKey, clientIp);

    const { accessToken, refreshToken } = await this.issueTokens(
      auth.authId,
      auth.user.role,
      auth.tokenVersion,
    );

    return {
      accessToken,
      refreshToken,
      user: { id: auth.user.id, role: auth.user.role },
    };
  }

  /**
   * Per-auth-id-and-IP lockout.
   *
   * The route throttle is keyed on IP by default, so a whole school behind one
   * NAT shared a single 5-per-minute budget and locked each other out at 8:30am.
   * Counting per auth id alone fixed that, but let anyone who knew an auth id
   * lock its owner out by failing five logins repeatedly from anywhere. Keying
   * on auth id and IP together keeps the protection against repeated attempts
   * on one account from one host without letting another host burn the victim's
   * budget, and without punishing shared egress.
   *
   * Fails *open* if Redis is unavailable: an infrastructure outage must not stop
   * the school from logging in.
   */
  private async assertLoginNotLocked(
    throttleKey: string,
    clientIp: string,
  ): Promise<void> {
    try {
      const attempts = Number(
        (await this.authRedis.get<number>(
          loginFailureKey(throttleKey, clientIp),
        )) ?? 0,
      );

      if (attempts >= LOGIN_MAX_FAILURES) {
        // Nest ships no TooManyRequestsException, so 429 is raised directly.
        throw new HttpException(
          'Too many failed login attempts. Try again in a few minutes.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`[auth] login lockout check skipped: ${String(err)}`);
    }
  }

  private async recordLoginFailure(
    throttleKey: string,
    clientIp: string,
  ): Promise<void> {
    try {
      const key = loginFailureKey(throttleKey, clientIp);
      const attempts = await this.authRedis.incr(key);

      if (attempts === 1) {
        await this.authRedis.expire(key, LOGIN_LOCK_SECONDS);
      }
    } catch (err) {
      this.logger.warn(`[auth] could not record login failure: ${String(err)}`);
    }
  }

  private async clearLoginFailures(
    throttleKey: string,
    clientIp: string,
  ): Promise<void> {
    try {
      await this.authRedis.del(loginFailureKey(throttleKey, clientIp));
    } catch (err) {
      this.logger.warn(`[auth] could not clear login failures: ${String(err)}`);
    }
  }

  async refresh(dto: refreshDto) {
    const part = dto.refreshToken.split('.');

    if (part.length !== 2) {
      throw new UnauthorizedException(INVALID_REFRESH);
    }
    const [tokenId, tokenSecret] = part;

    const refresh = await this.prisma.refreshToken.findUnique({
      where: { tokenId },
      include: { auth: { include: { user: true } } },
    });

    if (!refresh) {
      throw new UnauthorizedException(INVALID_REFRESH);
    }

    const valid = await bcrypt.compare(tokenSecret, refresh.tokenHash);
    if (!valid) {
      throw new UnauthorizedException(INVALID_REFRESH);
    }

    if (refresh.expiresAt < new Date()) {
      throw new UnauthorizedException(INVALID_REFRESH);
    }

    if (refresh.tokenVersion !== refresh.auth.tokenVersion) {
      throw new UnauthorizedException(INVALID_REFRESH);
    }

    // A deactivated user could otherwise keep minting pairs from a token
    // issued before deactivation.
    if (!refresh.auth.user.isActive) {
      throw new UnauthorizedException(INVALID_REFRESH);
    }

    // Claim the token *before* issuing a replacement. `deleteMany` is the
    // atomic gate: two concurrent refreshes both pass the checks above, but
    // only one sees count === 1, so exactly one pair is ever minted from a
    // given token. Previously the new pair was issued first and the old row
    // deleted afterwards, so a race produced two live pairs — and the loser's
    // `delete` then threw on an already-deleted row.
    const claimed = await this.prisma.$transaction(async (tx) => {
      const res = await tx.refreshToken.deleteMany({ where: { tokenId } });

      // Opportunistic cleanup: rows only linger for abandoned logins, and this
      // keeps any given user's table from growing without a scheduled job.
      await tx.refreshToken.deleteMany({
        where: { authId: refresh.authId, expiresAt: { lt: new Date() } },
      });

      return res.count;
    });

    if (claimed === 0) {
      throw new UnauthorizedException(INVALID_REFRESH);
    }

    // Issues tokens directly rather than routing through login(), so no real
    // password is ever needed here.
    return this.issueTokens(
      refresh.auth.authId,
      refresh.auth.user.role,
      refresh.auth.tokenVersion,
    );
  }

  /**
   * Live counts for the admin dashboard.
   *
   * Deliberately NOT read from `School.noOfStudents` / `noOfTeacher`: those
   * columns are only ever written by `prisma/dummy.ts`, so they froze at the
   * seed value and every enrolment, transfer or deactivation left them stale.
   * Counting is cheap here (two indexed counts on `schoolId`) and cannot drift.
   *
   * `noOfBoys` / `noOfGirls` are always null: `User` has no gender field, so
   * the seeded values were an invented even split. Returning null lets the
   * client omit those tiles instead of showing a fabricated 50/50.
   */
  private async schoolStats(schoolId: string) {
    const currentYearId = await resolveCurrentAcademicYearId(this.prisma);
    const currentYearSection = {
      academicYearId: currentYearId ?? '__no_current_year__',
    };

    const [noOfStudents, noOfTeacher] = await Promise.all([
      this.prisma.user.count({
        where: {
          schoolId,
          role: 'Student',
          isActive: true,
          section: currentYearSection,
        },
      }),
      this.prisma.user.count({
        where: { schoolId, role: 'Teacher', isActive: true },
      }),
    ]);

    return {
      noOfStudents,
      noOfTeacher,
      noOfBoys: null as number | null,
      noOfGirls: null as number | null,
    };
  }

  async getMe(userRef: UserRef) {
    this.logger.log('[get-me]');
    const authId = authIdFromRef(userRef);
    const cacheKey = `me:${authId}`;
    const cached = await this.profileRedis.get(cacheKey);

    if (cached) {
      return { source: 'redis', data: cached };
    }

    // Guard-enriched callers already carry userId, so a cache miss is one
    // joined user query rather than auth + user + relation fan-out.
    const identity = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'User not found',
    );

    // A teacher's profile lists what they teach *this year*. Teaching rows are
    // kept per section and never deleted when a year ends, so without this the
    // profile accumulates last year's subjects (and a unique `classTeacherOf`
    // can point at last year's section until it is reassigned).
    const currentYearId =
      identity.role === 'Teacher'
        ? await resolveCurrentAcademicYearId(this.prisma)
        : null;

    const user = await this.prisma.user.findUnique({
      where: { id: identity.userId },
      relationLoadStrategy: 'join',
      include: {
        details: true,
        section: {
          include: {
            class: true,
            classTeacher: { include: { details: true } },
          },
        },
        teachingAssignments: {
          where:
            identity.role === 'Teacher'
              ? {
                  sectionSubject: {
                    section: {
                      academicYearId: currentYearId ?? '__no_current_year__',
                    },
                  },
                }
              : undefined,
          select: {
            sectionSubject: {
              select: {
                subject: { select: { name: true } },
                section: {
                  select: { name: true, class: { select: { name: true } } },
                },
              },
            },
          },
        },
        classTeacherOf: { include: { class: true } },
        combination: true,
        school: true,
        inventoryRooms: { select: { id: true }, take: 1 },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const profile = {
      id: user.id,
      role: user.role,
      isActive: user.isActive,
      isLibrarian: user.isLibrarian,
      isAccountant: user.isAccountant,
      // Defaults to false: an older backend without the relation, or a
      // non-teacher, must not read as a lab in-charge.
      isInCharge:
        user.role === 'Teacher' &&
        user.isActive &&
        (user.inventoryRooms?.length ?? 0) > 0,
      details: user.details
        ? {
            name: user.details.name,
            profilePic: user.details.profilePic,
            email: user.details.email,
          }
        : null,
      school: user.school
        ? {
            // The id, not just the name: `createStudent` requires a `schoolId`,
            // and this was the only place an admin's own school was described.
            // Without it the manual create-student form had no id to send and
            // the app could not use the endpoint at all.
            id: user.school.id,
            name: user.school.name,
            ...(user.role === 'Admin' &&
              (await this.schoolStats(user.school.id))),
          }
        : null,
      section: user.section
        ? {
            name: user.section.name,
            session: user.section.session,
            class: user.section.class
              ? { name: user.section.class.name }
              : null,
            classTeacher: user.section.classTeacher
              ? {
                  details: user.section.classTeacher.details
                    ? { name: user.section.classTeacher.details.name }
                    : null,
                }
              : null,
          }
        : null,
      combination: user.combination
        ? {
            name: user.combination.name,
            stream: user.combination.stream,
          }
        : null,
      language: user.language,
      // The wire key stays `teachingSubjects` — that is what the teacher profile
      // renders — but it is assembled from the join rows now. One subject cannot
      // appear twice for a teacher because the rows are unique on
      // [sectionSubjectId, teacherId].
      teachingSubjects: user.teachingAssignments.map((a) => ({
        subject: { name: a.sectionSubject.subject.name },
        section: {
          name: a.sectionSubject.section.name,
          class: a.sectionSubject.section.class
            ? { name: a.sectionSubject.section.class.name }
            : null,
        },
      })),
      classTeacherOf:
        user.classTeacherOf &&
        (identity.role !== 'Teacher' ||
          user.classTeacherOf.academicYearId === currentYearId)
          ? {
              name: user.classTeacherOf.name,
              class: user.classTeacherOf.class
                ? { name: user.classTeacherOf.class.name }
                : null,
            }
          : null,
    };

    await this.profileRedis.set(cacheKey, profile, 300);

    return { data: profile, source: 'db' };
  }

  async logOut(authId: string, jti: string, exp: number) {
    this.logger.warn('[logged-out]');
    const nowInSeconds = Math.floor(Date.now() / 1000);
    const ttl = exp - nowInSeconds;

    await this.prisma.$transaction(async (tx) => {
      const updatedAuth = await tx.auth.update({
        where: { authId },
        data: { tokenVersion: { increment: 1 } },
        select: { userId: true },
      });
      await tx.refreshToken.deleteMany({ where: { authId } });
      await tx.deviceToken.deleteMany({
        where: { userId: updatedAuth.userId },
      });
    });

    if (ttl > 0) {
      try {
        await this.authRedis.set(`blacklist:${jti}`, true, ttl);
      } catch (err) {
        this.logger.warn(
          `[auth] logout blacklist write failed after durable revocation: ${String(err)}`,
        );
      }
    }

    await this.profileRedis.del(`me:${authId}`);

    return { message: 'Logged out successful' };
  }

  async changePassword(authId: string, dto: changePasswordDto) {
    this.logger.verbose('[change-pass]');
    const auth = await this.prisma.auth.findUnique({
      where: { authId },
      include: { user: true },
    });

    if (!auth) {
      throw new UnauthorizedException('User not found');
    }

    const oldPasswordMatches = await bcrypt.compare(
      dto.oldPassWord,
      auth.password,
    );

    if (!oldPasswordMatches) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    if (dto.newPassWord === dto.oldPassWord) {
      throw new BadRequestException(
        'New password must be different from the old one',
      );
    }

    const newHash = await bcrypt.hash(dto.newPassWord, 10);

    const updatedAuth = await this.prisma.auth.update({
      where: { authId },
      data: {
        password: newHash,
        tokenVersion: { increment: 1 },
      },
    });

    // FIX: revoke all existing refresh tokens on password change,
    // otherwise a stolen refresh token still works after a password reset.
    await this.prisma.refreshToken.deleteMany({ where: { authId } });

    await this.profileRedis.del(`me:${authId}`);

    const { accessToken, refreshToken } = await this.issueTokens(
      updatedAuth.authId,
      auth.user.role,
      updatedAuth.tokenVersion,
    );

    return {
      message: 'Password changed successfully.',
      accessToken,
      refreshToken,
      user: { id: auth.user.id, role: auth.user.role },
    };
  }

  async getStudentProfile(userRef: UserRef) {
    const identity = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    const user = await this.prisma.user.findUnique({
      where: { id: identity.userId },
      relationLoadStrategy: 'join',
      select: {
        role: true,
        language: true,
        details: { select: { name: true, profilePic: true } },
        school: { select: { name: true } },
        combination: { select: { name: true, stream: true } },
        section: {
          select: {
            name: true,
            class: { select: { name: true } },
            classTeacher: {
              select: { details: { select: { name: true } } },
            },
          },
        },
      },
    });

    if (!user) throw new NotFoundException('profile not found');
    return user;
  }

  async getTeacherProfile(userRef: UserRef) {
    const identity = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    const user = await this.prisma.user.findUnique({
      where: { id: identity.userId },
      relationLoadStrategy: 'join',
      select: {
        role: true,
        details: { select: { name: true, profilePic: true } },
        school: { select: { name: true } },
        teachingAssignments: {
          select: {
            sectionSubject: {
              select: {
                subject: { select: { name: true } },
                section: {
                  select: { name: true, class: { select: { name: true } } },
                },
              },
            },
          },
        },
        classTeacherOf: {
          select: { name: true, class: { select: { name: true } } },
        },
      },
    });

    if (!user) throw new NotFoundException('profile not found');

    // Keep the flat `teachingSubjects` shape this method has always returned,
    // even though the rows now come from the join table.
    const { teachingAssignments, ...rest } = user;
    return {
      ...rest,
      teachingSubjects: teachingAssignments.map((a) => ({
        subject: a.sectionSubject.subject,
        section: a.sectionSubject.section,
      })),
    };
  }

  async getAdminProfile(userRef: UserRef) {
    const identity = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    const user = await this.prisma.user.findUnique({
      where: { id: identity.userId },
      select: {
        role: true,
        details: { select: { name: true, profilePic: true } },
        school: { select: { id: true, name: true } },
      },
    });

    if (!user) throw new NotFoundException('profile not found');

    return {
      role: user.role,
      details: user.details,
      school: user.school
        ? {
            name: user.school.name,
            ...(await this.schoolStats(user.school.id)),
          }
        : null,
    };
  }

  async getAllStudents(
    sectionId: string,
    userRef: UserRef,
    subjectId?: string,
  ) {
    // `allowAnyTeacher` on purpose: reading a section's roster is no more
    // sensitive than marking its attendance, and attendance was relaxed to any
    // teacher for the same reason - the staff cover each other's sections, so
    // gating the roster behind an assignment left teachers looking at a class
    // they were about to take with an empty student list. The guard was also
    // the source of a wrong answer rather than an honest refusal, because the
    // Classes page renders a rejected request as "no students enrolled".
    //
    // This leaves only the role check: Teacher or Admin. A Student still cannot
    // read a roster, and the sectionId is still required and still validated.
    await assertSectionAccess(this.prisma, sectionId, userRef, {
      allowAnyTeacher: true,
    });

    const subject = subjectId
      ? await this.prisma.subject.findUnique({
          where: { id: subjectId },
          select: { name: true },
        })
      : null;

    if (subjectId && !subject) {
      throw new BadRequestException('Subject not found');
    }

    const res = await this.prisma.user.findMany({
      where: {
        role: 'Student',
        isActive: true,
        sectionId,
      },
      select: {
        id: true,
        language: true,
        combination: { select: { code: true, idCode: true } },
        details: {
          select: {
            name: true,
          },
        },
      },
    });

    return res
      .filter((x) => {
        if (!subject) return true;
        const allowed = studentSubjectNames(
          x.combination?.code ?? x.combination?.idCode,
          x.language,
        );
        return allowed === null || allowed.has(subject.name);
      })
      .map((x) => {
        return {
          name: x.details?.name,
          id: x.id,
        };
      });
  }
}
