/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '@/prisma/prisma.service';
import { AuthRedisService, ProfileRedisService } from '@/redis/redis.service';
import { LoggerService } from '@/logger/logger.service';

jest.mock('bcrypt');

describe('AuthService', () => {
  let service: AuthService;
  let prisma: jest.Mocked<PrismaService>;
  let jwtService: jest.Mocked<JwtService>;
  let redis: jest.Mock & Record<string, jest.Mock>;

  const identity = (over: Record<string, unknown> = {}) => ({
    userId: 'user-1',
    user: {
      role: 'Student',
      isActive: true,
      sectionId: null,
      combinationId: null,
      language: null,
      schoolId: null,
      classTeacherOf: null,
      ...over,
    },
  });

  const mockAuth = {
    id: 'auth-1',
    authId: 'nnpu1sb26ka1',
    password: 'hashed-password',
    userId: 'user-1',
    tokenVersion: 0,
    user: { id: 'user-1', role: 'Student', isActive: true },
  };

  beforeEach(async () => {
    redis = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      // incr/expire back the per-auth-id login lockout.
      incr: jest.fn(),
      expire: jest.fn(),
    } as unknown as jest.Mock & Record<string, jest.Mock>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: {
            auth: {
              findUnique: jest.fn(),
              // login() looks the id up case-insensitively, which the generated
              // unique input cannot express (no `mode`), so it uses findFirst.
              findFirst: jest.fn(),
              update: jest.fn(),
            },
            user: {
              findUnique: jest.fn(),
              findMany: jest.fn(),
              count: jest.fn(),
            },
            sectionSubject: {
              findFirst: jest.fn(),
            },
            // assertSectionAccess() (shared with attendance and marks) checks
            // the attachment through `section.findFirst`, not sectionSubject.
            section: {
              findFirst: jest.fn(),
            },
            academicYear: {
              findFirst: jest.fn().mockResolvedValue({ id: 'ay-current' }),
            },
            // FIX: was missing entirely — issueTokens()/changePassword() need this
            refreshToken: {
              create: jest.fn(),
              delete: jest.fn(),
              deleteMany: jest.fn(),
              findUnique: jest.fn(),
            },
            deviceToken: {
              deleteMany: jest.fn(),
            },
            // refresh() claims the token inside a transaction; per AGENTS.md
            // $transaction is mocked as jest.fn((callback) => callback(tx)).
            $transaction: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            signAsync: jest.fn(),
          },
        },
        { provide: AuthRedisService, useValue: redis },
        { provide: ProfileRedisService, useValue: redis },
        {
          provide: LoggerService,
          useValue: {
            log: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
            verbose: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(AuthService);
    prisma = module.get(PrismaService);
    jwtService = module.get(JwtService);
    redis = module.get(AuthRedisService);

    // Default transaction behaviour: run the callback against the same mock, and
    // report one row claimed so refresh() proceeds.
    (prisma.$transaction as jest.Mock).mockImplementation(
      (cb: (tx: unknown) => unknown) => cb(prisma),
    );
    (prisma.auth.update as jest.Mock).mockResolvedValue({
      userId: mockAuth.userId,
    });
    (prisma.refreshToken.deleteMany as jest.Mock).mockResolvedValue({
      count: 1,
    });
    (prisma.deviceToken.deleteMany as jest.Mock).mockResolvedValue({
      count: 1,
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('login', () => {
    it('throws UnauthorizedException if authId does not exist', async () => {
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.login({ authId: 'nope', password: 'whatever' }),
      ).rejects.toThrow('Invalid auth id or password');
    });

    it('matches the stored auth id regardless of the case it is typed in', async () => {
      // Stored ids are mixed case by construction (the segment codes are
      // upper-cased when the id is built), but the credential email and an ID
      // card will show it however they were produced, and a person lowercase is
      // still a person. An exact match made all of those fail with the same
      // "invalid auth id or password" as a wrong password, so the case was
      // invisible as the actual problem.
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-secret');
      (jwtService.signAsync as jest.Mock).mockResolvedValue('signed-token');
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});

      const { accessToken } = await service.login({
        authId: mockAuth.authId.toUpperCase(),
        password: 'correct',
      });

      expect(accessToken).toBe('signed-token');
      // Asserted on the submitted casing, not a lower-cased copy: the
      // insensitivity must come from `mode`, since lower-casing the query would
      // only ever match a lower-cased column.
      expect(prisma.auth.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            authId: {
              equals: mockAuth.authId.toUpperCase(),
              mode: 'insensitive',
            },
          },
        }),
      );
    });

    it('trims whitespace around the auth id', async () => {
      // This arrives pasted from a mail or a spreadsheet more often than it is
      // typed, and a trailing space used to be as fatal as a wrong password.
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-secret');
      (jwtService.signAsync as jest.Mock).mockResolvedValue('signed-token');
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});

      await service.login({
        authId: `  ${mockAuth.authId}  `,
        password: 'correct',
      });

      expect(prisma.auth.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { authId: { equals: mockAuth.authId, mode: 'insensitive' } },
        }),
      );
    });

    it('throws UnauthorizedException if password does not match', async () => {
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.login({ authId: mockAuth.authId, password: 'wrong' }),
      ).rejects.toThrow('Invalid auth id or password');

      // The deactivation guard runs before the password check, so a wrong
      // password must not be reported as a deactivated account.
      expect(bcrypt.compare).toHaveBeenCalled();
    });

    it('reports a deactivated account with the same message as a bad password', async () => {
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue({
        ...mockAuth,
        user: { ...mockAuth.user, isActive: false },
      });

      await expect(
        service.login({ authId: mockAuth.authId, password: 'correct' }),
      ).rejects.toThrow('Invalid auth id or password');

      // Deliberately no longer says "This account has been deactivated": that
      // told anyone who guessed a valid auth id that the account existed.
      expect(jwtService.signAsync).not.toHaveBeenCalled();
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('uses the same message for an unknown auth id as for a wrong password', async () => {
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.login({ authId: 'does-not-exist', password: 'whatever' }),
      ).rejects.toThrow('Invalid auth id or password');
    });

    it('still runs bcrypt on the unknown-auth-id path', async () => {
      // Otherwise response time alone reveals which auth ids exist.
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.login({ authId: 'does-not-exist', password: 'whatever' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(bcrypt.compare).toHaveBeenCalled();
    });

    it('returns an accessToken, refreshToken, and user on successful login', async () => {
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-secret');
      (jwtService.signAsync as jest.Mock).mockResolvedValue('signed-token');
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});

      const result = await service.login({
        authId: mockAuth.authId,
        password: 'correct',
      });

      expect(result).toEqual({
        accessToken: 'signed-token',
        refreshToken: expect.any(String),
        user: { id: mockAuth.user.id, role: mockAuth.user.role },
      });
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          authId: mockAuth.authId,
          role: mockAuth.user.role,
          tokenVersion: mockAuth.tokenVersion,
        }),
      );
      expect(prisma.refreshToken.create).toHaveBeenCalled();
    });
  });

  describe('getMe', () => {
    it('returns cached data if present, without hitting the DB', async () => {
      const cachedUser = { id: 'user-1', role: 'Student' };
      redis.get.mockResolvedValue(cachedUser);

      const result = await service.getMe(mockAuth.authId);

      expect(result).toEqual({ source: 'redis', data: cachedUser });
      expect(prisma.auth.findUnique).not.toHaveBeenCalled();
    });

    it('throws UnauthorizedException if auth record not found', async () => {
      redis.get.mockResolvedValue(null);
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.getMe('missing')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException if user record not found', async () => {
      redis.get.mockResolvedValue(null);
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(identity());
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.getMe(mockAuth.authId)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('reports live school counts for an Admin and never fabricates gender stats', async () => {
      redis.get.mockResolvedValue(null);
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(identity());
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        role: 'Admin',
        isActive: true,
        details: { name: 'Admin', profilePic: null, email: 'a@b.com' },
        section: null,
        teachingAssignments: [],
        classTeacherOf: null,
        combination: null,
        school: { id: 'school-1', name: 'School' },
      });
      (prisma.user.count as jest.Mock)
        .mockResolvedValueOnce(500) // students
        .mockResolvedValueOnce(20); // teachers

      // getMe wraps the profile in { source, data }.
      const { data } = await service.getMe(mockAuth.authId);

      expect(prisma.user.count).toHaveBeenCalledWith({
        where: {
          schoolId: 'school-1',
          role: 'Student',
          isActive: true,
          section: { academicYearId: 'ay-current' },
        },
      });
      expect(prisma.user.count).toHaveBeenCalledWith({
        where: { schoolId: 'school-1', role: 'Teacher', isActive: true },
      });
      expect((data as { school: unknown }).school).toEqual({
        id: 'school-1',
        name: 'School',
        noOfStudents: 500,
        noOfTeacher: 20,
        noOfBoys: null,
        noOfGirls: null,
      });
    });

    it('fetches from DB and caches the result on a cache miss', async () => {
      const fullUser = {
        id: 'user-1',
        role: 'Student',
        isActive: true,
        isLibrarian: false,
        isAccountant: true,
        isInCharge: false,
        details: { name: 'Test', profilePic: null, email: 'test@test.com' },
        section: {
          name: 'A',
          session: 'SCI-A',
          class: { name: 'I PUC' },
          classTeacher: { details: { name: 'Teacher' } },
        },
        teachingAssignments: [],
        classTeacherOf: null,
        combination: { name: 'PCMB', stream: 'Science' },
        language: 'Kannada',
        school: { id: 'school-1', name: 'School' },
      };
      redis.get.mockResolvedValue(null);
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(identity());
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(fullUser);

      const expectedProfile = {
        id: 'user-1',
        role: 'Student',
        isActive: true,
        isLibrarian: false,
        isAccountant: true,
        isInCharge: false,
        details: { name: 'Test', profilePic: null, email: 'test@test.com' },
        school: { id: 'school-1', name: 'School' },
        section: {
          name: 'A',
          session: 'SCI-A',
          class: { name: 'I PUC' },
          classTeacher: { details: { name: 'Teacher' } },
        },
        combination: { name: 'PCMB', stream: 'Science' },
        language: 'Kannada',
        teachingSubjects: [],
        classTeacherOf: null,
      };

      const result = await service.getMe(mockAuth.authId);

      expect(result).toEqual({ source: 'db', data: expectedProfile });
      expect(redis.set).toHaveBeenCalledWith(
        `me:${mockAuth.authId}`,
        expectedProfile,
        300,
      );
    });

    it('sets isInCharge only for an active teacher with at least one room', async () => {
      const baseUser = {
        id: 'user-1',
        isActive: true,
        isLibrarian: false,
        isAccountant: false,
        details: null,
        section: null,
        teachingAssignments: [],
        classTeacherOf: null,
        combination: null,
        language: null,
        school: null,
      };
      const cases: Array<{
        role: 'Teacher' | 'Admin' | 'Student';
        isActive?: boolean;
        rooms: Array<{ id: string }>;
        expected: boolean;
      }> = [
        { role: 'Teacher', rooms: [{ id: 'room-1' }], expected: true },
        { role: 'Teacher', rooms: [], expected: false },
        {
          role: 'Teacher',
          isActive: false,
          rooms: [{ id: 'room-1' }],
          expected: false,
        },
        { role: 'Admin', rooms: [{ id: 'room-1' }], expected: false },
        { role: 'Student', rooms: [], expected: false },
      ];

      for (const entry of cases) {
        redis.get.mockResolvedValue(null);
        (prisma.auth.findUnique as jest.Mock).mockResolvedValue(
          identity({ role: entry.role }),
        );
        (prisma.user.findUnique as jest.Mock).mockResolvedValue({
          ...baseUser,
          role: entry.role,
          isActive: entry.isActive ?? true,
          inventoryRooms: entry.rooms,
        });

        const { data } = await service.getMe(mockAuth.authId);
        expect((data as { isInCharge?: boolean }).isInCharge).toBe(
          entry.expected,
        );
      }
    });
  });

  describe('logOut', () => {
    it('blacklists the token for the remaining ttl', async () => {
      const nowInSeconds = Math.floor(Date.now() / 1000);
      const exp = nowInSeconds + 600;

      const result = await service.logOut(mockAuth.authId, 'some-jti', exp);

      expect(prisma.auth.update).toHaveBeenCalledWith({
        where: { authId: mockAuth.authId },
        data: { tokenVersion: { increment: 1 } },
        select: { userId: true },
      });
      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { authId: mockAuth.authId },
      });
      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: mockAuth.userId },
      });
      expect(redis.set).toHaveBeenCalledWith(
        'blacklist:some-jti',
        true,
        expect.any(Number),
      );
      expect(result).toEqual({ message: 'Logged out successful' });
    });

    it('revokes the 30-day refresh tokens, not just the access token', async () => {
      const nowInSeconds = Math.floor(Date.now() / 1000);

      await service.logOut(mockAuth.authId, 'some-jti', nowInSeconds + 600);

      // Without this, "logout" left a usable refresh token behind.
      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { authId: mockAuth.authId },
      });
    });

    it('clears the cached profile', async () => {
      const nowInSeconds = Math.floor(Date.now() / 1000);

      await service.logOut(mockAuth.authId, 'some-jti', nowInSeconds + 600);

      expect(redis.del).toHaveBeenCalledWith(`me:${mockAuth.authId}`);
    });

    it('revokes refresh tokens even when the access token already expired', async () => {
      const nowInSeconds = Math.floor(Date.now() / 1000);

      await service.logOut(mockAuth.authId, 'some-jti', nowInSeconds - 10);

      expect(redis.set).not.toHaveBeenCalled();
      expect(prisma.auth.update).toHaveBeenCalledWith({
        where: { authId: mockAuth.authId },
        data: { tokenVersion: { increment: 1 } },
        select: { userId: true },
      });
      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { authId: mockAuth.authId },
      });
      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: mockAuth.userId },
      });
    });

    it('keeps logout effective when the Redis blacklist write fails', async () => {
      const nowInSeconds = Math.floor(Date.now() / 1000);
      redis.set.mockRejectedValue(new Error('redis down'));

      await expect(
        service.logOut(mockAuth.authId, 'some-jti', nowInSeconds + 600),
      ).resolves.toEqual({ message: 'Logged out successful' });

      expect(prisma.auth.update).toHaveBeenCalledWith({
        where: { authId: mockAuth.authId },
        data: { tokenVersion: { increment: 1 } },
        select: { userId: true },
      });
      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { authId: mockAuth.authId },
      });
      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: mockAuth.userId },
      });
    });
  });

  describe('changePassword', () => {
    it('throws UnauthorizedException if user not found', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.changePassword(mockAuth.authId, {
          oldPassWord: 'x',
          newPassWord: 'y',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if old password is incorrect', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.changePassword(mockAuth.authId, {
          oldPassWord: 'wrong',
          newPassWord: 'newPass',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws BadRequestException when new password equals the old one', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(
        service.changePassword(mockAuth.authId, {
          oldPassWord: 'correct',
          newPassWord: 'correct',
        }),
      ).rejects.toThrow(BadRequestException);

      // Must not touch the DB when the new password reuses the old one.
      expect(prisma.auth.update).not.toHaveBeenCalled();
      expect(bcrypt.hash).not.toHaveBeenCalled();
    });

    it('updates password, revokes old refresh tokens, and returns a new token pair', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('new-hashed-password');
      (prisma.auth.update as jest.Mock).mockResolvedValue({
        ...mockAuth,
        password: 'new-hashed-password',
        tokenVersion: 1,
      });
      (prisma.refreshToken.deleteMany as jest.Mock).mockResolvedValue({
        count: 1,
      });
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});
      (jwtService.signAsync as jest.Mock).mockResolvedValue('new-token');

      const result = await service.changePassword(mockAuth.authId, {
        oldPassWord: 'correct',
        newPassWord: 'newpass',
      });

      expect(prisma.auth.update).toHaveBeenCalledWith({
        where: { authId: mockAuth.authId },
        data: {
          password: 'new-hashed-password',
          tokenVersion: { increment: 1 },
        },
      });
      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { authId: mockAuth.authId },
      });
      expect(redis.del).toHaveBeenCalledWith(`me:${mockAuth.authId}`);
      expect(result).toEqual({
        message: 'Password changed successfully.',
        accessToken: 'new-token',
        refreshToken: expect.any(String),
        user: { id: mockAuth.user.id, role: mockAuth.user.role },
      });
    });
  });

  describe('refresh', () => {
    const mockRefreshRecord = {
      tokenId: 'token-1',
      tokenHash: 'hashed-secret',
      authId: mockAuth.authId,
      tokenVersion: 0,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60), // 1hr from now
      auth: {
        authId: mockAuth.authId,
        tokenVersion: 0,
        user: { id: 'user-1', role: 'Student', isActive: true },
      },
    };

    it('throws UnauthorizedException if refreshToken is malformed (no dot)', async () => {
      await expect(
        service.refresh({ refreshToken: 'not-a-valid-token' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if refreshToken has too many parts', async () => {
      await expect(service.refresh({ refreshToken: 'a.b.c' })).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException if tokenId is not found', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.refresh({ refreshToken: 'token-1.some-secret' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if token is expired', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue({
        ...mockRefreshRecord,
        expiresAt: new Date(Date.now() - 1000), // already expired
      });

      await expect(
        service.refresh({ refreshToken: 'token-1.some-secret' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if secret does not match hash', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(
        mockRefreshRecord,
      );
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.refresh({ refreshToken: 'token-1.wrong-secret' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects refresh tokens issued before a durable logout revocation', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue({
        ...mockRefreshRecord,
        auth: {
          ...mockRefreshRecord.auth,
          tokenVersion: mockRefreshRecord.tokenVersion + 1,
        },
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(
        service.refresh({ refreshToken: 'token-1.correct-secret' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('issues a new token pair and deletes the old refresh token on success', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(
        mockRefreshRecord,
      );
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('new-hashed-secret');
      (jwtService.signAsync as jest.Mock).mockResolvedValue('new-access-token');
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});
      (prisma.refreshToken.delete as jest.Mock).mockResolvedValue({});

      const result = await service.refresh({
        refreshToken: 'token-1.correct-secret',
      });

      expect(result).toEqual({
        accessToken: 'new-access-token',
        refreshToken: expect.any(String),
      });
      // Claims the token with deleteMany (the atomic gate) rather than delete,
      // so a concurrent refresh of the same token cannot both proceed.
      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { tokenId: 'token-1' },
      });
      expect(prisma.refreshToken.delete).not.toHaveBeenCalled();
      expect(prisma.refreshToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tokenVersion: mockRefreshRecord.auth.tokenVersion,
        }),
      });
    });
  });
  describe('getAllStudents authorization', () => {
    // assertSectionAccess reads the role off `auth.user` rather than making a
    // second `user.findUnique`.
    const asAdmin = () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'admin-1',
        user: { role: 'Admin' },
      });
    };

    const asTeacher = () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
    };

    it('lets any teacher read any section, assigned or not', async () => {
      // Deliberate, and the reason the attachment lookup below is skipped
      // entirely. Staff cover each other's sections; gating the roster behind
      // an assignment made the Classes page report "no students enrolled" for a
      // class the teacher was about to walk into.
      asTeacher();
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        { id: 'student-1', details: { name: 'A' } },
      ]);

      await expect(
        service.getAllStudents('section-9', 'teacher-auth'),
      ).resolves.toEqual([{ id: 'student-1', name: 'A' }]);

      expect(prisma.section.findFirst).not.toHaveBeenCalled();
    });

    it('still refuses a student', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue({
        userId: 'student-1',
        user: { role: 'Student' },
      });
      (prisma.section.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.getAllStudents('section-9', 'student-auth'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it('lets an Admin list any section without an assignment check', async () => {
      asAdmin();
      (prisma.user.findMany as jest.Mock).mockResolvedValue([]);

      await expect(
        service.getAllStudents('section-1', 'admin-auth'),
      ).resolves.toEqual([]);

      expect(prisma.section.findFirst).not.toHaveBeenCalled();
    });

    it('always filters by the requested section and active students', async () => {
      asAdmin();
      (prisma.user.findMany as jest.Mock).mockResolvedValue([]);

      await service.getAllStudents('section-1', 'admin-auth');

      // Guards the original bug shape: an undefined sectionId would drop this
      // filter and return the whole school.
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ sectionId: 'section-1' }),
        }),
      );
    });
  });
  describe('per-auth-id-and-IP login lockout', () => {
    const ip = '203.0.113.10';
    const keyFor = (authId: string, clientIp = ip) =>
      `login:fail:${authId}:${clientIp}`;

    const asRealUser = () => {
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    };

    it('locks the account after repeated failures', async () => {
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      redis.get.mockResolvedValue(5);
      redis.incr.mockResolvedValue(1);

      await expect(
        service.login({ authId: mockAuth.authId, password: 'wrong' }, ip),
      ).rejects.toMatchObject({ status: 429 });

      // Must not even reach the credential check once locked.
      expect(prisma.auth.findFirst).not.toHaveBeenCalled();
    });

    it('shares one counter across the case variants of an auth id', async () => {
      // Keyed on the submitted casing, `NNPU...` would be a fresh budget, so a
      // lockout could be shed by toggling case on the next attempt.
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      redis.get.mockResolvedValue(0);
      redis.incr.mockResolvedValue(1);

      await service
        .login({ authId: mockAuth.authId.toUpperCase(), password: 'wrong' }, ip)
        .catch(() => undefined);

      expect(redis.incr).toHaveBeenCalledWith(
        keyFor(mockAuth.authId.toLowerCase()),
      );
    });

    it('records each failure against both the auth id and the IP', async () => {
      // Keyed on the auth id alone, anyone who knew it could lock its owner out
      // by failing five logins from anywhere. The IP in the key keeps one
      // attacker's failures from consuming the victim's budget.
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      redis.get.mockResolvedValue(0);
      redis.incr.mockResolvedValue(1);

      await service
        .login({ authId: mockAuth.authId, password: 'wrong' }, ip)
        .catch(() => undefined);

      expect(redis.incr).toHaveBeenCalledWith(
        keyFor(mockAuth.authId.toLowerCase()),
      );
    });

    it('does not lock the same auth id out from a different IP', async () => {
      const attackerIp = '198.51.100.7';
      // The attacker's lock is spent, but the victim's IP has its own budget.
      redis.get.mockImplementation((key: string) =>
        Promise.resolve(
          key === keyFor(mockAuth.authId.toLowerCase(), attackerIp) ? 5 : 0,
        ),
      );
      asRealUser();
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});
      (jwtService.signAsync as jest.Mock).mockResolvedValue('signed-token');

      await expect(
        service.login({ authId: mockAuth.authId, password: 'correct' }, ip),
      ).resolves.toHaveProperty('accessToken');
    });

    it('sets the lock TTL only on the first failure', async () => {
      (prisma.auth.findFirst as jest.Mock).mockResolvedValue(mockAuth);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      redis.get.mockResolvedValue(0);
      redis.incr.mockResolvedValue(3);

      await service
        .login({ authId: mockAuth.authId, password: 'wrong' }, ip)
        .catch(() => undefined);

      expect(redis.expire).not.toHaveBeenCalled();
    });

    it('clears the counter after a successful login', async () => {
      asRealUser();
      redis.get.mockResolvedValue(0);

      await service.login({ authId: mockAuth.authId, password: 'correct' }, ip);

      expect(redis.del).toHaveBeenCalledWith(
        keyFor(mockAuth.authId.toLowerCase()),
      );
    });

    it('fails open when Redis is unavailable', async () => {
      // An infrastructure outage must not stop the school logging in.
      asRealUser();
      redis.get.mockRejectedValue(new Error('redis down'));
      redis.incr.mockRejectedValue(new Error('redis down'));
      redis.del.mockRejectedValue(new Error('redis down'));

      await expect(
        service.login({ authId: mockAuth.authId, password: 'correct' }),
      ).resolves.toHaveProperty('accessToken');
    });
  });

  describe('refresh atomicity', () => {
    const activeRefresh = {
      tokenId: 'token-1',
      tokenHash: 'hashed-secret',
      authId: mockAuth.authId,
      tokenVersion: 0,
      expiresAt: new Date(Date.now() + 1000 * 60 * 60),
      auth: {
        authId: mockAuth.authId,
        tokenVersion: 0,
        user: { id: 'user-1', role: 'Student', isActive: true },
      },
    };

    it('rejects a second use of the same refresh token', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(
        activeRefresh,
      );
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      // Simulates the loser's claim: the row is already gone.
      (prisma.refreshToken.deleteMany as jest.Mock).mockResolvedValue({
        count: 0,
      });

      await expect(
        service.refresh({ refreshToken: 'token-1.secret' }),
      ).rejects.toThrow('Invalid refresh token');

      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('rejects a refresh for a deactivated user', async () => {
      // Regression: no isActive check, so a deactivated account could keep
      // minting pairs from a token issued before deactivation.
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue({
        ...activeRefresh,
        auth: {
          ...activeRefresh.auth,
          user: { ...activeRefresh.auth.user, isActive: false },
        },
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(
        service.refresh({ refreshToken: 'token-1.secret' }),
      ).rejects.toThrow('Invalid refresh token');
    });

    it('purges the user expired refresh tokens while claiming', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(
        activeRefresh,
      );
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (prisma.refreshToken.deleteMany as jest.Mock).mockResolvedValue({
        count: 1,
      });

      await service.refresh({ refreshToken: 'token-1.secret' });

      // Expired rows were never cleaned up, so they accumulated indefinitely.
      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: {
          authId: mockAuth.authId,
          expiresAt: { lt: expect.any(Date) },
        },
      });
    });
  });
});
