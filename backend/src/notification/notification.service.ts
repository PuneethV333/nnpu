import { LoggerService } from '@/logger/logger.service';
import { PrismaService } from '@/prisma/prisma.service';
import { FirebaseService } from '@/firebase/firebase.service';
import { NotificationType } from '@/generated/prisma';
import { Injectable } from '@nestjs/common';
import { resolveAuthIdentity } from '@/common/utils/auth-identity.util';
import type { UserRef } from '@/auth/types/auth-user.type';
import { RegisterDeviceDto } from './dto/register-device.dto';

@Injectable()
export class NotificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly firebase: FirebaseService,
  ) {}

  async getMyNotifications(userRef: UserRef) {
    this.logger.log('[get-notification]');
    const { userId } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'User not found',
    );

    return await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markAsRead(notificationId: string, userRef: UserRef) {
    const { userId } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'User not found',
    );

    return await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });
  }

  async registerDevice(userRef: UserRef, dto: RegisterDeviceDto) {
    const { userId } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    const res = await this.prisma.deviceToken.upsert({
      where: { token: dto.token },
      update: { userId, platform: dto.platform },
      create: { userId, token: dto.token, platform: dto.platform },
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
    data?: Record<string, string>,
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
      // Every push carries its NotificationType so clients can route taps
      // without guessing from title/body. The argument wins over any
      // caller-supplied key so the payload always matches the stored row.
      const pushData = { ...(data ?? {}), type };
      const result = await this.firebase.sendPush(
        tokens,
        title,
        body,
        pushData,
      );

      if (result && result.invalidTokens.length > 0) {
        this.logger.warn(
          `[notifyUsers] removing ${result.invalidTokens.length} unregistered device token(s) type=${type}`,
        );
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
