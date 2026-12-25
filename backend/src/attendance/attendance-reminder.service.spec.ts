import { Test, TestingModule } from '@nestjs/testing';
import { AttendanceReminderService } from './attendance-reminder.service';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { FirebaseService } from '@/firebase/firebase.service';
import { zonedToday } from '@/common/utils/date.util';

type NotificationRow = {
  userId: string;
  type: string;
  title: string;
  body: string;
};

describe('AttendanceReminderService', () => {
  let service: AttendanceReminderService;
  let prisma: {
    academicCalendarDay: { findUnique: jest.Mock };
    academicYear: { findFirst: jest.Mock };
    section: { findMany: jest.Mock };
    attendance: { groupBy: jest.Mock };
    notification: { findMany: jest.Mock; createMany: jest.Mock };
    deviceToken: { findMany: jest.Mock; deleteMany: jest.Mock };
  };
  let firebase: { sendPush: jest.Mock };
  let notifications: NotificationRow[];

  beforeEach(async () => {
    notifications = [];

    prisma = {
      academicYear: {
        findFirst: jest.fn().mockResolvedValue({ id: 'ay-current' }),
      },
      academicCalendarDay: {
        findUnique: jest.fn().mockResolvedValue({
          date: zonedToday(),
          type: 'Working',
        }),
      },
      section: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'section-1',
            name: '1-SCI-A',
            classTeacherId: 'teacher-1',
            class: { name: '1' },
            _count: { students: 2 },
          },
        ]),
      },
      attendance: {
        groupBy: jest.fn().mockResolvedValue([]),
      },
      notification: {
        findMany: jest.fn(
          ({ where }: { where: { userId: { in: string[] } } }) =>
            Promise.resolve(
              notifications.filter(
                (n) =>
                  n.type === 'AttendancePending' &&
                  where.userId.in.includes(n.userId),
              ),
            ),
        ),
        createMany: jest.fn(({ data }: { data: NotificationRow[] }) => {
          notifications.push(...data);
          return Promise.resolve({ count: data.length });
        }),
      },
      deviceToken: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ userId: 'teacher-1', token: 'token-1' }]),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };

    firebase = {
      sendPush: jest
        .fn()
        .mockResolvedValue({ successCount: 1, invalidTokens: [] }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttendanceReminderService,
        { provide: PrismaService, useValue: prisma },
        { provide: FirebaseService, useValue: firebase },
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

    service = module.get(AttendanceReminderService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('only considers sections in the current academic year', async () => {
    await service.remindPendingAttendance();

    const findMany = prisma.section.findMany as unknown as jest.Mock<
      unknown,
      [{ where: { academicYearId?: string } }]
    >;
    expect(findMany.mock.calls[0][0].where.academicYearId).toBe('ay-current');
  });

  it('is idempotent across two runs: one notification and one push', async () => {
    await service.remindPendingAttendance();
    await service.remindPendingAttendance();

    expect(prisma.notification.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [
        {
          userId: 'teacher-1',
          type: 'AttendancePending',
          title: 'Attendance not taken',
          body: "Attendance for 1-SCI-A hasn't been marked yet.",
        },
      ],
    });
    expect(firebase.sendPush).toHaveBeenCalledTimes(1);
    expect(prisma.notification.findMany).toHaveBeenCalledTimes(2);

    const today = zonedToday();
    type FindManyArgs = [{ where: { createdAt: { gte: Date; lt: Date } } }];
    const findManyMock = prisma.notification.findMany as unknown as jest.Mock<
      unknown,
      FindManyArgs
    >;
    const query = findManyMock.mock.calls[0][0];
    expect(query.where.createdAt.gte).toEqual(today);
    expect(query.where.createdAt.lt).toEqual(
      new Date(today.getTime() + 24 * 60 * 60 * 1000),
    );
  });

  it('still removes invalid FCM tokens reported by a push', async () => {
    firebase.sendPush.mockResolvedValue({
      successCount: 0,
      invalidTokens: ['dead-token'],
    });

    await service.remindPendingAttendance();

    expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
      where: { token: { in: ['dead-token'] } },
    });
  });

  it('only loads device tokens for active users', async () => {
    await service.remindPendingAttendance();

    expect(prisma.deviceToken.findMany).toHaveBeenCalledWith({
      where: {
        userId: { in: ['teacher-1'] },
        user: { isActive: true },
      },
    });
  });

  it('skips non-working days', async () => {
    prisma.academicCalendarDay.findUnique.mockResolvedValue({
      date: zonedToday(),
      type: 'Holiday',
    });

    await service.remindPendingAttendance();

    expect(prisma.section.findMany).not.toHaveBeenCalled();
    expect(prisma.notification.findMany).not.toHaveBeenCalled();
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
    expect(firebase.sendPush).not.toHaveBeenCalled();
  });
});
