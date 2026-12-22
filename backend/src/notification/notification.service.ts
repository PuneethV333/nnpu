import { LoggerService } from '@/logger/logger.service';
import { PrismaService } from '@/prisma/prisma.service';
import { FirebaseService } from '@/firebase/firebase.service';
import { NotificationType } from '@/generated/prisma';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { RegisterDeviceDto } from './dto/register-device.dto';

@Injectable()
export class NotificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly firebase: FirebaseService,
  ) {}

  async getMyNotifications(authId: string) {
    this.logger.log('[get-notification]');
    const auth = await this.prisma.auth.findUnique({
      where: { authId },
      select: { userId: true },
    });

    if (!auth) {
      throw new UnauthorizedException('User not found');
    }

    return await this.prisma.notification.findMany({
      where: { userId: auth.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markAsRead(notificationId: string, authId: string) {
    const auth = await this.prisma.auth.findUnique({
      where: { authId },
      select: { userId: true },
    });

    if (!auth) {
      throw new UnauthorizedException('User not found');
    }

    return await this.prisma.notification.updateMany({
      where: { id: notificationId, userId: auth.userId },
      data: { isRead: true },
    });
  }

  async registerDevice(authId: string, dto: RegisterDeviceDto) {
    const auth = await this.prisma.auth.findUnique({
      where: { authId },
      select: { userId: true },
    });

    if (!auth) {
      throw new UnauthorizedException('user not found');
    }

    const res = await this.prisma.deviceToken.upsert({
      where: { token: dto.token },
      update: { userId: auth.userId, platform: dto.platform },
      create: { userId: auth.userId, token: dto.token, platform: dto.platform },
    });

    return res;
  }

  /**
   * Persist in-app notifications for the given users and dispatch FCM push
   * messages to their registered device tokens. Never throws so a push failure
   * cannot roll back or fail the caller's core business operation.
   */
  async notifyUsers(
    userIds: string[],
    type: NotificationType,
    title: string,
    body: string,
  ): Promise<void> {
    const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueUserIds.length === 0) return;

    try {
      await this.prisma.notification.createMany({
        data: uniqueUserIds.map((userId) => ({
          userId,
          type,
          title,
          body,
        })),
      });

      // Deactivation deletes device tokens, but an already-stored token for an
      // inactive account (e.g. from before that cleanup) must still never be
      // pushed to.
      const deviceTokens = await this.prisma.deviceToken.findMany({
        where: {
          userId: { in: uniqueUserIds },
          user: { isActive: true },
        },
        select: { token: true },
      });

      if (deviceTokens.length === 0) return;

      const tokens = deviceTokens.map((d) => d.token);
      const result = await this.firebase.sendPush(tokens, title, body);

      if (result && result.invalidTokens.length > 0) {
        await this.prisma.deviceToken.deleteMany({
          where: { token: { in: result.invalidTokens } },
        });
      }
    } catch (err) {
      this.logger.error(
        `[notifyUsers] failed for type=${type} count=${uniqueUserIds.length}: ${String(err)}`,
      );
    }
  }
}
