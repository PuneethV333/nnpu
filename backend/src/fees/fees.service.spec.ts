// Jest's `expect.objectContaining` / `expect.any` are typed `any`, so asserting
// a partial shape trips no-unsafe-assignment on every field. Same allowance the
// other specs here take; the assertion is still exact at runtime.
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FeesService } from './fees.service';
import { RazorpayService } from './razorpay.service';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { NotificationService } from '@/notification/notification.service';
import { AttendanceRedisService } from '@/redis/redis.service';
import { STUDENT_PERFORMANCE_CACHE_PREFIX } from '@/common/utils/cache-keys';
import { AppConstants } from '@/common/constants/app.constants';

const INVOICE = {
  id: 'invoice-1',
  studentId: 'student-1',
  totalAmount: 10000,
  paidAmount: 4000,
  status: 'Partial',
};

const mockAppConstants = {
  config: {
    get: jest.fn((key: string) => {
      if (key === 'DEFAULT_PASSWORD') return 'nnpu123';
      if (key === 'ATTENDANCE_EDIT_GRACE_DAYS') return 1;
      if (key === 'UNLINKED_PENDING_TTL_MS') return 120_000;
      if (key === 'LINKED_PENDING_TTL_MS') return 1_800_000;
      return undefined;
    }),
  },
  attendanceEditGraceDays: 1,
  defaultPassword: 'nnpu123',
  unlinkedPendingTtlMs: 120_000,
  linkedPendingTtlMs: 1_800_000,
};

type MockDelegate = Record<string, jest.Mock>;

type TransactionMock = {
  payment: MockDelegate;
  $queryRaw: jest.Mock;
  $executeRaw: jest.Mock;
};

type PrismaMock = {
  auth: MockDelegate;
  user: MockDelegate;
  section: MockDelegate;
  feeStructure: MockDelegate;
  invoice: MockDelegate;
  payment: MockDelegate;
  $queryRaw: jest.Mock;
  $executeRaw: jest.Mock;
  $transaction: jest.Mock;
};

describe('FeesService', () => {
  let service: FeesService;
  let prisma: PrismaMock;
  let transaction: TransactionMock;
  let razorpay: {
    createOrder: jest.Mock;
    fetchPayment: jest.Mock;
    verifyPaymentSignature: jest.Mock;
    capturePayment: jest.Mock;
  };
  let config: { get: jest.Mock };
  let notifications: { notifyUsers: jest.Mock };
  let redis: { delPattern: jest.Mock };

  const asUser = (
    userId = 'student-1',
    role: 'Student' | 'Admin' | 'Teacher' = 'Student',
  ) =>
    prisma.auth.findUnique.mockResolvedValue({
      userId,
      user: { role },
    });

  const withInvoice = (over: Record<string, unknown> = {}) =>
    prisma.invoice.findUnique.mockResolvedValue({
      ...INVOICE,
      student: {},
      ...over,
    });

  beforeEach(async () => {
    transaction = {
      payment: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn().mockResolvedValue({}),
      },
      $queryRaw: jest.fn().mockResolvedValue([INVOICE]),
      $executeRaw: jest.fn().mockResolvedValue(1),
    };

    prisma = {
      auth: { findUnique: jest.fn() },
      user: { findUnique: jest.fn() },
      section: { findUnique: jest.fn() },
      feeStructure: { findUnique: jest.fn() },
      invoice: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        create: jest.fn(),
        count: jest.fn(),
        aggregate: jest.fn(),
      },
      payment: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        create: jest.fn(),
        deleteMany: jest.fn(),
      },
      $queryRaw: jest.fn(),
      $executeRaw: jest.fn(),
      $transaction: jest
        .fn()
        .mockImplementation((cb: (tx: TransactionMock) => Promise<unknown>) =>
          cb(transaction),
        ),
    };

    razorpay = {
      createOrder: jest.fn().mockResolvedValue({ id: 'order-1' }),
      fetchPayment: jest.fn().mockResolvedValue({
        id: 'pay-1',
        amount: 1000,
        status: 'captured',
        order_id: 'order-1',
        currency: 'INR',
      }),
      verifyPaymentSignature: jest.fn().mockReturnValue(true),
      capturePayment: jest.fn().mockResolvedValue({ amount: 1000 }),
    };

    config = {
      get: jest.fn((key: string) => {
        if (key === 'RAZORPAY_KEY_ID') return 'rzp_test_123';
        if (key === 'RAZORPAY_WEBHOOK_SECRET') return 'whsec_123';
        return undefined;
      }),
    };

    notifications = { notifyUsers: jest.fn().mockResolvedValue(undefined) };
    redis = { delPattern: jest.fn().mockResolvedValue(0) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FeesService,
        { provide: ConfigService, useValue: config },
        { provide: RazorpayService, useValue: razorpay },
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationService, useValue: notifications },
        {
          provide: AttendanceRedisService,
          useValue: redis,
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
        {
          provide: AppConstants,
          useValue: mockAppConstants,
        },
      ],
    }).compile();

    service = module.get(FeesService);
  });

  describe('createPaymentOrder', () => {
    it('rejects an unknown auth record', async () => {
      prisma.auth.findUnique.mockResolvedValue(null);

      await expect(
        service.createPaymentOrder('invoice-1', 'ghost'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects a missing invoice', async () => {
      asUser();
      prisma.invoice.findUnique.mockResolvedValue(null);

      await expect(
        service.createPaymentOrder('invoice-1', 'auth-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("rejects paying for another student's invoice", async () => {
      asUser('teacher-1', 'Teacher');
      withInvoice();

      await expect(
        service.createPaymentOrder('invoice-1', 'auth-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('reuses an open pending payment with the same amount', async () => {
      asUser();
      withInvoice();
      transaction.payment.findFirst.mockResolvedValue({
        id: 'pay-1',
        status: 'Pending',
        amount: 6000,
        method: 'RAZORPAY',
        razorpayOrderId: 'order-1',
      });
      transaction.payment.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.createPaymentOrder('invoice-1', 'auth-1');

      expect(result.orderId).toBe('order-1');
      expect(razorpay.createOrder).not.toHaveBeenCalled();
    });
  });

  describe('recordManualPayment', () => {
    it('records a cash payment for the full balance', async () => {
      asUser();
      withInvoice();
      prisma.$queryRaw.mockResolvedValueOnce([
        { ...INVOICE, paidAmount: 4000 },
      ]);
      prisma.payment.create.mockResolvedValue({ id: 'pay-new' });
      prisma.$executeRaw.mockResolvedValue(1);

      const result = await service.recordManualPayment('invoice-1', {
        method: 'CASH',
      });

      expect(result.method).toBe('CASH');
      expect(result.amount).toBe(6000);
      expect(result.balanceAmount).toBe(0);
      expect(redis.delPattern).toHaveBeenCalledWith(
        STUDENT_PERFORMANCE_CACHE_PREFIX,
      );
    });

    it('rejects an amount greater than the balance', async () => {
      asUser();
      withInvoice();
      prisma.$queryRaw.mockResolvedValueOnce([
        { ...INVOICE, paidAmount: 4000 },
      ]);

      await expect(
        service.recordManualPayment('invoice-1', {
          method: 'CASH',
          amount: 7000,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
