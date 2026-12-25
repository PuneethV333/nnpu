import { UnauthorizedException } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
import type { AuthenticatedUser, UserRef } from '@/auth/types/auth-user.type';
import {
  AUTH_IDENTITY_USER_SELECT,
  toAuthenticatedUser,
} from '@/auth/types/auth-user.type';

const hasIdentityFields = (
  value: NonNullable<Exclude<UserRef, string>>,
): value is AuthenticatedUser =>
  typeof (value as Partial<AuthenticatedUser>).userId === 'string' &&
  typeof (value as Partial<AuthenticatedUser>).isActive === 'boolean' &&
  'sectionId' in value &&
  'combinationId' in value &&
  'language' in value &&
  'schoolId' in value &&
  'classTeacherSectionId' in value;

/**
 * Resolves the authenticated caller from either the guard-enriched request
 * user or a bare authId.
 *
 * The guard path performs no database query — the whole point of attaching the
 * user fields in `JwtAuthGuard`. The string path is kept for internal callers,
 * cron-adjacent code and test helpers that only have an authId; it uses the
 * same single joined query so behaviour is identical.
 */
export const resolveAuthIdentity = async (
  prisma: Pick<PrismaService, 'auth'>,
  ref: UserRef,
  notFoundMessage = 'User not found',
): Promise<AuthenticatedUser> => {
  if (typeof ref !== 'string' && hasIdentityFields(ref)) {
    return ref;
  }

  const authId = typeof ref === 'string' ? ref : ref.authId;
  const tokenClaims =
    typeof ref === 'string'
      ? {
          authId,
          role: undefined as unknown as AuthenticatedUser['role'],
          jti: '',
          tokenVersion: 0,
        }
      : ref;

  const auth = await prisma.auth.findUnique({
    where: { authId },
    select: {
      userId: true,
      user: { select: AUTH_IDENTITY_USER_SELECT },
    },
    relationLoadStrategy: 'join',
  });

  if (!auth) {
    throw new UnauthorizedException(notFoundMessage);
  }

  return toAuthenticatedUser(tokenClaims, auth.userId, auth.user);
};

export const authIdFromRef = (ref: UserRef): string =>
  typeof ref === 'string' ? ref : ref.authId;
