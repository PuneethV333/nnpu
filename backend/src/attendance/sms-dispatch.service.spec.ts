import { SmsDispatchService } from './sms-dispatch.service';
import { NotificationType } from '@/generated/prisma';
import { zonedToday, toDayKey } from '@/common/utils/date.util';

describe('SmsDispatchService', () => {
  let service: SmsDispatchService;
  let prisma: {
    academicCalendarDay: { findUnique: jest.Mock };
    academicYear: { findFirst: jest.Mock };
    section: { findMany: jest.Mock };
    attendance: { groupBy: jest.Mock; findMany: jest.Mock };
    user: { findMany: jest.Mock };
    notification: { findMany: jest.Mock };
  };
  let notifications: { notifyUsers: jest.Mock };
  let config: { get: jest.Mock };
  let fetchMock: jest.Mock;

  beforeEach(() => {
    prisma = {
      academicCalendarDay: {
        findUnique: jest.fn().mockResolvedValue({ type: 'Working' }),
      },
      academicYear: { findFirst: jest.fn().mockResolvedValue({ id: 'ay-1' }) },
      section: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 's1',
            name: '1-SCI-A',
            session: 'SCI-A',
            class: { name: '1' },
            _count: { students: 2 },
          },
        ]),
      },
      attendance: {
        groupBy: jest.fn().mockResolvedValue([{ sectionId: 's1', _count: 2 }]),
        findMany: jest.fn().mockResolvedValue([]),
      },
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'admin-1' }]) },
      notification: { findMany: jest.fn().mockResolvedValue([]) },
    };
    notifications = { notifyUsers: jest.fn().mockResolvedValue(undefined) };
    config = {
      get: jest.fn((key: string) => {
        const values: Record<string, string> = {
          SMS_SERVER_URL: 'https://sms.example.test/',
          SMS_NNPU_API_KEY: 'nnpu-secret-key-123456',
          SMS_ALERT_AFTER_MINUTES: '15',
        };
        return values[key];
      }),
    };
    fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchMock;

    service = new SmsDispatchService(
      prisma as never,
      {
        log: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
      } as never,
      config as never,
      notifications as never,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('skips non-working days without posting', async () => {
    prisma.academicCalendarDay.findUnique.mockResolvedValue({
      type: 'Holiday',
    });

    const result = await service.dispatchDailyAbsentees();

    expect(result.skipped).toMatch(/not a working day/);
    expect(prisma.section.findMany).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('leaves out sections with unsubmitted attendance and logs them', async () => {
    prisma.section.findMany.mockResolvedValue([
      {
        id: 's1',
        name: '1-SCI-A',
        session: 'SCI-A',
        class: { name: '1' },
        _count: { students: 2 },
      },
      {
        id: 's2',
        name: '1-COM-A',
        session: 'COM-A',
        class: { name: '1' },
        _count: { students: 2 },
      },
      {
        id: 's3',
        name: '2-SCI-A',
        session: 'SCI-A',
        class: { name: '2' },
        _count: { students: 1 },
      },
    ]);
    prisma.attendance.groupBy.mockResolvedValue([
      { sectionId: 's1', _count: 2 },
      { sectionId: 's2', _count: 1 },
    ]);
    prisma.attendance.findMany.mockResolvedValue([
      {
        studentId: 'stu-1',
        sectionId: 's1',
        student: {
          isActive: true,
          details: { name: 'Student A', parentPhone: '9876543210' },
        },
      },
      {
        studentId: 'stu-2',
        sectionId: 's1',
        student: {
          isActive: true,
          details: { name: 'Student B', parentPhone: null },
        },
      },
    ]);

    const result = await service.dispatchDailyAbsentees();

    expect(result.sectionsSubmitted).toBe(1);
    expect(result.sectionsPending).toEqual(['1-COM-A', '2-SCI-A']);
    expect(result.skippedMissingPhone).toBe(1);
    expect(result.posted).toBe(1);

    const findManyArgs = prisma.attendance.findMany.mock.calls[0] as [
      { where: { sectionId: { in: string[] } } },
    ];
    expect(findManyArgs[0].where.sectionId).toEqual({ in: ['s1'] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://sms.example.test/api/absentees');
    expect((init.headers as Record<string, string>)['x-api-key']).toBe(
      'nnpu-secret-key-123456',
    );
    if (typeof init.body !== 'string') {
      throw new Error('expected a JSON string body');
    }
    const payload = JSON.parse(init.body) as {
      date: string;
      students: Array<Record<string, string>>;
    };
    expect(payload.date).toBe(toDayKey(zonedToday()));
    expect(payload.students).toEqual([
      {
        studentId: 'stu-1',
        contactNumber: '9876543210',
        name: 'Student A',
        class: 'I PUC',
        section: 'Science A',
      },
    ]);
  });

  it('refuses non-HTTPS SMS_SERVER_URL', async () => {
    config.get.mockImplementation((key: string) =>
      key === 'SMS_SERVER_URL'
        ? 'http://sms.example.test'
        : 'nnpu-secret-key-123456',
    );

    await expect(service.dispatchDailyAbsentees()).rejects.toThrow(/HTTPS/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws when the SMS server rejects the POST with a 4xx', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401 });

    await expect(service.dispatchDailyAbsentees()).rejects.toThrow(
      /could not post|retried/i,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('alerts admins once when the batch is unclaimed after 15 minutes', async () => {
    const old = new Date(Date.now() - 20 * 60_000).toISOString();
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          exists: true,
          claimed: false,
          createdAt: old,
          counts: { total: 12 },
        }),
    });

    const result = await service.checkSenderClaimAlert();

    expect(result.alerted).toBe(true);
    expect(result.adminsAlerted).toBe(1);
    expect(notifications.notifyUsers).toHaveBeenCalledWith(
      ['admin-1'],
      NotificationType.SmsSenderAlert,
      expect.stringMatching(/not started/i),
      expect.stringContaining('12 students'),
    );

    // A second check on the same day does not alert the same admin again.
    prisma.notification.findMany.mockResolvedValue([{ userId: 'admin-1' }]);
    const second = await service.checkSenderClaimAlert();
    expect(second.alerted).toBe(false);
    expect(notifications.notifyUsers).toHaveBeenCalledTimes(1);
  });

  it('does not alert when the phone claimed the batch or within 15 minutes', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          exists: true,
          claimed: true,
          createdAt: new Date(Date.now() - 30 * 60_000).toISOString(),
          counts: { total: 12 },
        }),
    });
    expect((await service.checkSenderClaimAlert()).alerted).toBe(false);

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          exists: true,
          claimed: false,
          createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
          counts: { total: 12 },
        }),
    });
    expect((await service.checkSenderClaimAlert()).alerted).toBe(false);
    expect(notifications.notifyUsers).not.toHaveBeenCalled();
  });
});
