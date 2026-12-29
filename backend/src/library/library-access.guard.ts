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
 * Access to the student-facing and read-only library routes (catalogue,
 * reservations and "my" loan/fine history).
 *
 * Students use these routes directly; Admins and teachers with
 * `isLibrarian=true` need them for the library desk. A teacher without the
 * librarian flag has no library access at all and is rejected here just as
 * `LibraryGuard` rejects them from the staff routes. The database row is
 * checked on every request so revoking access takes effect immediately.
 */
@Injectable()
export class LibraryAccessGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const user = req.user as Partial<AuthenticatedUser> | undefined;
    if (!user?.userId) {
      throw new ForbiddenException('Library access required');
    }

    const row = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: { role: true, isActive: true, isLibrarian: true },
    });

    if (!row || !row.isActive) {
      throw new ForbiddenException('Library access required');
    }

    if (row.role === 'Student' || row.role === 'Admin') return true;
    if (row.role === 'Teacher' && row.isLibrarian) return true;

    throw new ForbiddenException('Library access required');
  }
}
