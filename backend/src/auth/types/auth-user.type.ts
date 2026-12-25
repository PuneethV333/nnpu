import type { JwtPayload } from './jwt-payload.type';
import type { Prisma, Role, SecondLanguage } from '@/generated/prisma';

/**
 * The caller fields the JWT guard resolves in its single auth query and
 * attaches to `req.user`.
 *
 * They are optional on the wire-facing `UserRef` type because the JWT token
 * itself carries only `authId`, `role`, `jti` and `tokenVersion`; the fields
 * below are added by `JwtAuthGuard` on every authenticated request.
 */
export type AuthIdentityFields = {
  userId: string;
  isActive: boolean;
  sectionId: string | null;
  combinationId: string | null;
  language: SecondLanguage | null;
  schoolId: string | null;
  classTeacherSectionId: string | null;
};

export type AuthenticatedUser = JwtPayload & AuthIdentityFields;

/**
 * Anything a service method can use to identify the caller.
 *
 * Controllers pass the guard-enriched request user so the service does not
 * re-query `Auth` + `User` on every request. Existing callers/tests can still
 * pass a bare authId, in which case `resolveAuthIdentity` falls back to a
 * single joined lookup.
 */
export type UserRef = string | JwtPayload;

export const AUTH_IDENTITY_USER_SELECT = {
  role: true,
  isActive: true,
  sectionId: true,
  combinationId: true,
  language: true,
  schoolId: true,
  classTeacherOf: { select: { id: true } },
} satisfies Prisma.UserSelect;

export type AuthIdentityUserRow = {
  role: Role;
  isActive: boolean;
  sectionId: string | null;
  combinationId: string | null;
  language: SecondLanguage | null;
  schoolId: string | null;
  classTeacherOf?: { id: string } | null;
};

export const toAuthenticatedUser = (
  payload: JwtPayload,
  userId: string,
  user: AuthIdentityUserRow,
): AuthenticatedUser => ({
  ...payload,
  role: user.role,
  userId,
  isActive: user.isActive,
  sectionId: user.sectionId,
  combinationId: user.combinationId,
  language: user.language,
  schoolId: user.schoolId,
  classTeacherSectionId: user.classTeacherOf?.id ?? null,
});
