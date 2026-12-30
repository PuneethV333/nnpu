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
 * Room in-charge access.
 *
 * Only an active Teacher who currently has at least one room assigned is
 * allowed past this guard. Both the active flag and the assignment are read
 * from the database on every request so revoking or deactivating the teacher
 * takes effect immediately rather than when the JWT expires.
 *
 * Per-room ownership is still checked inside the service, because holding one
 * room must never grant access to another teacher's room.
 */
@Injectable()
export class InventoryInChargeGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const user = req.user as Partial<AuthenticatedUser> | undefined;
    if (!user?.userId) {
      throw new ForbiddenException('Lab in-charge access required');
    }

    const row = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: {
        role: true,
        isActive: true,
        inventoryRooms: { select: { id: true }, take: 1 },
      },
    });

    if (
      !row ||
      !row.isActive ||
      row.role !== 'Teacher' ||
      row.inventoryRooms.length === 0
    ) {
      throw new ForbiddenException('Lab in-charge access required');
    }

    return true;
  }
}
