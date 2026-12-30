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
 * Inventory staff access.
 *
 * Admins always have access. A Teacher has access only while an Admin has set
 * `User.isAccountant`, and the flag is read from the database on every request
 * so revoking it takes effect immediately rather than when the JWT expires.
 * Students and ordinary teachers are denied.
 */
@Injectable()
export class InventoryGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const user = req.user as Partial<AuthenticatedUser> | undefined;
    if (!user?.userId) {
      throw new ForbiddenException('Inventory access required');
    }

    const row = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: { role: true, isActive: true, isAccountant: true },
    });

    if (!row || !row.isActive) {
      throw new ForbiddenException('Inventory access required');
    }

    if (row.role === 'Admin') return true;
    if (row.role === 'Teacher' && row.isAccountant) return true;

    throw new ForbiddenException('Inventory access required');
  }
}
