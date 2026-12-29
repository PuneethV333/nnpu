import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '@/auth/types/auth-user.type';
import { PrismaService } from '@/prisma/prisma.service';

/**
 * Staff access to the library back office.
 *
 * There is deliberately no `Librarian` role: a librarian is a `Teacher` whose
 * `User.isLibrarian` flag an Admin has set, and they keep all normal teacher
 * access. `isLibrarian` is read from the database on every request rather than
 * trusted from the JWT, so turning it off takes effect immediately without
 * waiting for an access token to expire. Admins are deliberately NOT allowed:
 * they manage policies and librarian assignment, not the circulation desk.
 */
@Injectable()
export class LibraryGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    // JwtAuthGuard attaches the DB-resolved identity fields on top of the JWT
    // payload; the ambient Express type only describes the bare payload.
    const user = req.user as Partial<AuthenticatedUser> | undefined;
    if (!user?.userId) {
      throw new ForbiddenException('Library staff access required');
    }

    const row = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: { role: true, isActive: true, isLibrarian: true },
    });

    if (!row || !row.isActive) {
      throw new ForbiddenException('Library staff access required');
    }

    if (row.role === 'Teacher' && row.isLibrarian) return true;

    throw new ForbiddenException('Library staff access required');
  }
}
