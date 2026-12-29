/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { NotificationService } from './notification.service';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { FirebaseService } from '@/firebase/firebase.service';
import { NotificationType } from '@/generated/prisma';

describe('NotificationService', () => {
  let service: NotificationService;
  let prisma: jest.Mocked<PrismaService>;
  let firebase: { sendPush: jest.Mock };

  const mockAuth = {
    userId: 'user-1',
    user: {
      role: 'Student',
      isActive: true,
      sectionId: null,
      combinationId: null,
      language: null,
      schoolId: null,
      classTeacherOf: null,
    },
  };

  beforeEach(async () => {
    firebase = { sendPush: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        {
          provide: PrismaService,
          useValue: {
            auth: { findUnique: jest.fn() },
            notification: {
              findMany: jest.fn(),
              updateMany: jest.fn(),
              createMany: jest.fn(),
            },
            deviceToken: {
              upsert: jest.fn(),
              findMany: jest.fn(),
              deleteMany: jest.fn(),
            },
          },
        },
        {
          provide: FirebaseService,
          useValue: firebase,
        },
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

    service = module.get(NotificationService);
    prisma = module.get(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getMyNotifications', () => {
    it('throws UnauthorizedException if auth record not found', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.getMyNotifications('missing')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('returns notifications for the resolved user', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(mockAuth);
      const mockNotifications = [{ id: 'n1', title: 'Test' }];
      (prisma.notification.findMany as jest.Mock).mockResolvedValue(
        mockNotifications,
      );

      const result = await service.getMyNotifications('nnpu1sb26ka1');

      expect(result).toEqual(mockNotifications);
      expect(prisma.notification.findMany).toHaveBeenCalledWith({
        where: { userId: mockAuth.userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
    });
  });

  describe('markAsRead', () => {
    it('throws UnauthorizedException if auth record not found', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.markAsRead('notif-1', 'missing')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('updates only notifications belonging to the resolved user', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(mockAuth);
      (prisma.notification.updateMany as jest.Mock).mockResolvedValue({
        count: 1,
      });

      const result = await service.markAsRead('notif-1', 'nnpu1sb26ka1');

      expect(result).toEqual({ count: 1 });
      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: { id: 'notif-1', userId: mockAuth.userId },
        data: { isRead: true },
      });
    });
  });

  describe('registerDevice', () => {
    it('throws UnauthorizedException if auth record not found', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.registerDevice('missing', {
          token: 'device-token',
          platform: 'android',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('upserts the device token for the resolved user', async () => {
      (prisma.auth.findUnique as jest.Mock).mockResolvedValue(mockAuth);
      const mockDeviceToken = {
        id: 'dt1',
        userId: mockAuth.userId,
        token: 'device-token',
        platform: 'android',
      };
      (prisma.deviceToken.upsert as jest.Mock).mockResolvedValue(
        mockDeviceToken,
      );

      const result = await service.registerDevice('nnputeacher1', {
        token: 'device-token',
        platform: 'android',
      });

      expect(result).toEqual(mockDeviceToken);
      expect(prisma.deviceToken.upsert).toHaveBeenCalledWith({
        where: { token: 'device-token' },
        update: { userId: mockAuth.userId, platform: 'android' },
        create: {
          userId: mockAuth.userId,
          token: 'device-token',
          platform: 'android',
        },
      });
    });
  });

  describe('notifyUsers', () => {
    it('sends pushes only to device tokens of active users', async () => {
      (prisma.notification.createMany as jest.Mock).mockResolvedValue({
        count: 2,
      });
      (prisma.deviceToken.findMany as jest.Mock).mockResolvedValue([
        { token: 'token-active' },
      ]);
      firebase.sendPush.mockResolvedValue({
        successCount: 1,
        invalidTokens: [],
      });

      await service.notifyUsers(
        ['user-1', 'user-2', 'user-1'],
        NotificationType.AttendanceUpdated,
        'Attendance Updated',
        'Updated',
      );

      expect(prisma.deviceToken.findMany).toHaveBeenCalledWith({
        where: {
          userId: { in: ['user-1', 'user-2'] },
          user: { isActive: true },
        },
        select: { token: true },
      });
      expect(firebase.sendPush).toHaveBeenCalledWith(
        ['token-active'],
        'Attendance Updated',
        'Updated',
        { type: NotificationType.AttendanceUpdated },
      );
    });

    it('does not call FCM when only inactive users have tokens', async () => {
      (prisma.notification.createMany as jest.Mock).mockResolvedValue({
        count: 1,
      });
      (prisma.deviceToken.findMany as jest.Mock).mockResolvedValue([]);

      await service.notifyUsers(
        ['user-1'],
        NotificationType.AttendanceUpdated,
        'Attendance Updated',
        'Updated',
      );

      expect(firebase.sendPush).not.toHaveBeenCalled();
    });

    it('sends optional data through to FCM and deletes unregistered tokens', async () => {
      (prisma.notification.createMany as jest.Mock).mockResolvedValue({
        count: 1,
      });
      (prisma.deviceToken.findMany as jest.Mock).mockResolvedValue([
        { token: 'dead-token' },
      ]);
      firebase.sendPush.mockResolvedValue({
        successCount: 0,
        invalidTokens: ['dead-token'],
      });
      (prisma.deviceToken.deleteMany as jest.Mock).mockResolvedValue({
        count: 1,
      });

      await service.notifyUsers(
        ['user-1'],
        NotificationType.BookIssued,
        'Book issued',
        'Due on 2026-01-10.',
        { loanId: 'loan-1' },
      );

      expect(firebase.sendPush).toHaveBeenCalledWith(
        ['dead-token'],
        'Book issued',
        'Due on 2026-01-10.',
        { loanId: 'loan-1', type: NotificationType.BookIssued },
      );
      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { token: { in: ['dead-token'] } },
      });
    });

    it('puts the NotificationType in data for every library push type', async () => {
      (prisma.notification.createMany as jest.Mock).mockResolvedValue({
        count: 1,
      });
      (prisma.deviceToken.findMany as jest.Mock).mockResolvedValue([
        { token: 'token-1' },
      ]);
      firebase.sendPush.mockResolvedValue({
        successCount: 1,
        invalidTokens: [],
      });

      const cases: Array<[NotificationType, Record<string, string>]> = [
        [NotificationType.BookIssued, { loanId: 'loan-1' }],
        [NotificationType.BookDueSoon, { loanId: 'loan-2' }],
        [NotificationType.BookOverdue, { loanId: 'loan-3' }],
        [
          NotificationType.BookReservationReady,
          { reservationId: 'res-1', bookId: 'book-1' },
        ],
        [NotificationType.LibraryFineAdded, { loanId: 'loan-4' }],
      ];

      for (const [type, data] of cases) {
        firebase.sendPush.mockClear();
        await service.notifyUsers(['user-1'], type, 'Title', 'Body', data);
        expect(firebase.sendPush).toHaveBeenCalledWith(
          ['token-1'],
          'Title',
          'Body',
          { ...data, type },
        );
      }
    });

    it('never lets caller data override the NotificationType', async () => {
      (prisma.notification.createMany as jest.Mock).mockResolvedValue({
        count: 1,
      });
      (prisma.deviceToken.findMany as jest.Mock).mockResolvedValue([
        { token: 'token-1' },
      ]);
      firebase.sendPush.mockResolvedValue({
        successCount: 1,
        invalidTokens: [],
      });

      await service.notifyUsers(
        ['user-1'],
        NotificationType.BookOverdue,
        'Book overdue',
        'Please return it.',
        { loanId: 'loan-1', type: 'SpoofedType' },
      );

      expect(firebase.sendPush).toHaveBeenCalledWith(
        ['token-1'],
        'Book overdue',
        'Please return it.',
        { loanId: 'loan-1', type: NotificationType.BookOverdue },
      );
    });
  });
});
