/* eslint-disable @typescript-eslint/no-unsafe-assignment */
// Jest's `expect.objectContaining` / `expect.any` are typed `any`, so asserting
// a partial shape trips no-unsafe-assignment on every field. Same allowance the
// other specs here take; the assertion is still exact at runtime.
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { FeesService } from './fees.service';
import { RazorpayService } from './razorpay.service';
import { PrismaService } from '@/prisma/prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { NotificationService } from '@/notification/notification.service';

const INVOICE = {
  id: 'invoice-1',
  studentId: 'student-1',
  totalAmount: 10000,
  paidAmount: 4000,
  status: 'Partial',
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
        create: jest.fn().mockResolvedValue({ id: 'payment-reserved' }),
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $queryRaw: jest.fn().mockResolvedValue([
        {
          id: 'invoice-1',
          studentId: 'student-1',
          totalAmount: 10000,
          paidAmount: 4000,
        },
      ]),
      $executeRaw: jest.fn().mockResolvedValue(1),
    };
    prisma = {
      auth: { findUnique: jest.fn() },
      user: { findMany: jest.fn() },
      section: { findFirst: jest.fn() },
      feeStructure: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      invoice: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        createMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      payment: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'payment-1' }),
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation(
      (callback: (tx: TransactionMock) => Promise<unknown>) =>
        callback(transaction),
    );
    razorpay = {
      createOrder: jest.fn().mockResolvedValue({ id: 'order_new' }),
      fetchPayment: jest.fn().mockResolvedValue({
        order_id: 'order_open',
        status: 'captured',
        captured: true,
        amount: 6000,
        currency: 'INR',
      }),
      verifyPaymentSignature: jest.fn().mockReturnValue(true),
      capturePayment: jest.fn().mockResolvedValue({
        status: 'captured',
        amount: 6000,
      }),
    };
    config = {
      get: jest.fn((k: string) =>
        k === 'RAZORPAY_KEY_ID' ? 'rzp_key' : 'secret',
      ),
    };
    notifications = {
      notifyUsers: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FeesService,
        { provide: ConfigService, useValue: config },
        { provide: RazorpayService, useValue: razorpay },
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationService, useValue: notifications },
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

    it('rejects an already-settled invoice using the locked balance', async () => {
      asUser();
      withInvoice();
      transaction.$queryRaw.mockResolvedValueOnce([
        {
          id: 'invoice-1',
          studentId: 'student-1',
          totalAmount: 10000,
          paidAmount: 10000,
        },
      ]);

      await expect(
        service.createPaymentOrder('invoice-1', 'auth-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('reserves the invoice before creating one provider order', async () => {
      asUser();
      withInvoice();

      await expect(
        service.createPaymentOrder('invoice-1', 'auth-1'),
      ).resolves.toMatchObject({ orderId: 'order_new', amount: 6000 });

      expect(transaction.payment.create).toHaveBeenCalledWith({
        data: {
          invoiceId: 'invoice-1',
          method: 'RAZORPAY',
          studentId: 'student-1',
          amount: 6000,
          status: 'Pending',
        },
      });
      expect(
        transaction.payment.create.mock.invocationCallOrder[0],
      ).toBeLessThan(razorpay.createOrder.mock.invocationCallOrder[0]);
      expect(prisma.payment.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'payment-reserved',
          status: 'Pending',
          razorpayOrderId: null,
        },
        data: { razorpayOrderId: 'order_new' },
      });
    });

    it('reuses the existing open order instead of minting a second one', async () => {
      asUser();
      withInvoice();
      transaction.payment.findFirst.mockResolvedValue({
        id: 'payment-open',
        method: 'RAZORPAY',
        razorpayOrderId: 'order_open',
        amount: 6000,
        status: 'Pending',
      });

      const result = await service.createPaymentOrder('invoice-1', 'auth-1');

      expect(result).toMatchObject({ orderId: 'order_open', amount: 6000 });
      expect(razorpay.createOrder).not.toHaveBeenCalled();
      expect(transaction.payment.create).not.toHaveBeenCalled();
    });

    it('does not replace an open order when its amount no longer matches', async () => {
      asUser();
      withInvoice();
      transaction.payment.findFirst.mockResolvedValue({
        id: 'payment-stale',
        method: 'RAZORPAY',
        razorpayOrderId: 'order_stale',
        amount: 9000,
        status: 'Pending',
      });

      await expect(
        service.createPaymentOrder('invoice-1', 'auth-1'),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(transaction.payment.updateMany).not.toHaveBeenCalled();
      expect(razorpay.createOrder).not.toHaveBeenCalled();
    });

    it('expires a stale unlinked reservation and creates a fresh order', async () => {
      asUser();
      withInvoice();
      transaction.payment.findFirst
        .mockResolvedValueOnce({
          id: 'payment-stuck',
          method: 'RAZORPAY',
          razorpayOrderId: null,
          amount: 6000,
          status: 'Pending',
          reference: null,
          createdAt: new Date(Date.now() - 5 * 60 * 1000),
        })
        .mockResolvedValueOnce(null);

      const result = await service.createPaymentOrder('invoice-1', 'auth-1');

      expect(result).toMatchObject({ orderId: 'order_new', amount: 6000 });
      expect(transaction.payment.updateMany).toHaveBeenCalledWith({
        where: { id: 'payment-stuck', status: 'Pending' },
        data: { status: 'Failed', reference: 'Expired' },
      });
      expect(razorpay.createOrder).toHaveBeenCalledWith(6000, 'inv_invoice-1');
    });

    it('keeps a fresh unlinked reservation locked while order creation is in flight', async () => {
      asUser();
      withInvoice();
      transaction.payment.findFirst.mockResolvedValueOnce({
        id: 'payment-inflight',
        method: 'RAZORPAY',
        razorpayOrderId: null,
        amount: 6000,
        status: 'Pending',
        reference: null,
        createdAt: new Date(Date.now() - 10 * 1000),
      });

      await expect(
        service.createPaymentOrder('invoice-1', 'auth-1'),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(transaction.payment.updateMany).not.toHaveBeenCalled();
      expect(razorpay.createOrder).not.toHaveBeenCalled();
    });

    it('expires a stale linked order with an outdated amount and creates a new order', async () => {
      asUser();
      withInvoice();
      transaction.payment.findFirst
        .mockResolvedValueOnce({
          id: 'payment-old',
          method: 'RAZORPAY',
          razorpayOrderId: 'order_old',
          amount: 9000,
          status: 'Pending',
          reference: null,
          createdAt: new Date(Date.now() - 45 * 60 * 1000),
        })
        .mockResolvedValueOnce(null);

      const result = await service.createPaymentOrder('invoice-1', 'auth-1');

      expect(result).toMatchObject({ orderId: 'order_new', amount: 6000 });
      expect(transaction.payment.updateMany).toHaveBeenCalledWith({
        where: { id: 'payment-old', status: 'Pending' },
        data: { status: 'Failed', reference: 'Expired' },
      });
      expect(razorpay.createOrder).toHaveBeenCalledWith(6000, 'inv_invoice-1');
    });

    it('reactivates a legacy failed order instead of creating another one', async () => {
      asUser();
      withInvoice();
      transaction.payment.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'payment-failed',
          method: 'RAZORPAY',
          razorpayOrderId: 'order_failed',
          amount: 6000,
          status: 'Failed',
        });

      const result = await service.createPaymentOrder('invoice-1', 'auth-1');

      expect(result).toMatchObject({ orderId: 'order_failed', amount: 6000 });
      expect(transaction.payment.updateMany).toHaveBeenCalledWith({
        where: { id: 'payment-failed', status: 'Failed' },
        data: { status: 'Pending' },
      });
      expect(razorpay.createOrder).not.toHaveBeenCalled();
    });
  });

  describe('verifyPayment', () => {
    it('checks Razorpay capture state before crediting the invoice', async () => {
      asUser();
      withInvoice();
      transaction.payment.findUnique.mockResolvedValue({
        id: 'payment-1',
        invoiceId: 'invoice-1',
        amount: 6000,
        refundAmount: 0,
        method: 'RAZORPAY',
        status: 'Pending',
      });

      await expect(
        service.verifyPayment({
          razorpay_order_id: 'order_open',
          razorpay_payment_id: 'pay_1',
          razorpay_signature: 'signature',
        }),
      ).resolves.toEqual({
        alreadyProcessed: false,
        refundRequired: false,
        refundAmount: 0,
      });

      expect(razorpay.fetchPayment).toHaveBeenCalledWith('pay_1');
      expect(transaction.payment.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'payment-1',
          OR: [{ status: 'Pending' }, { status: 'Failed', reference: null }],
        },
        data: expect.objectContaining({
          razorpayPaymentId: 'pay_1',
          razorpaySignature: 'signature',
          amount: 6000,
          refundAmount: 0,
          status: 'Success',
          reference: null,
        }),
      });
      expect(transaction.$executeRaw).toHaveBeenCalledTimes(1);
      expect(notifications.notifyUsers).toHaveBeenCalledTimes(1);
      expect(notifications.notifyUsers).toHaveBeenCalledWith(
        ['student-1'],
        'PaymentSuccessful',
        'Payment Successful',
        'Your fee payment of ₹60 has been recorded.',
      );
    });

    it('does not notify again for an already-processed payment', async () => {
      transaction.payment.findUnique.mockResolvedValue({
        id: 'payment-1',
        invoiceId: 'invoice-1',
        studentId: 'student-1',
        amount: 6000,
        refundAmount: 0,
        method: 'RAZORPAY',
        status: 'Success',
      });

      await expect(
        service.verifyPayment({
          razorpay_order_id: 'order_open',
          razorpay_payment_id: 'pay_1',
          razorpay_signature: 'signature',
        }),
      ).resolves.toEqual({
        alreadyProcessed: true,
        refundRequired: false,
        refundAmount: 0,
      });

      expect(transaction.payment.updateMany).not.toHaveBeenCalled();
      expect(notifications.notifyUsers).not.toHaveBeenCalled();
    });

    it.each(['Expired', 'Voided by admin'])(
      'marks a late capture on a %s order as RefundRequired instead of Success',
      async (reference) => {
        transaction.payment.findUnique.mockResolvedValue({
          id: 'payment-closed',
          invoiceId: 'invoice-1',
          studentId: 'student-1',
          amount: 6000,
          refundAmount: 0,
          method: 'RAZORPAY',
          status: 'Failed',
          reference,
        });

        await expect(
          service.verifyPayment({
            razorpay_order_id: 'order_open',
            razorpay_payment_id: 'pay_1',
            razorpay_signature: 'signature',
          }),
        ).resolves.toEqual({
          alreadyProcessed: false,
          refundRequired: true,
          refundAmount: 6000,
        });

        expect(transaction.payment.updateMany).toHaveBeenCalledWith({
          where: {
            id: 'payment-closed',
            status: 'Failed',
            reference: { not: null },
          },
          data: expect.objectContaining({
            razorpayPaymentId: 'pay_1',
            razorpaySignature: 'signature',
            amount: 6000,
            refundAmount: 6000,
            status: 'RefundRequired',
          }),
        });
        expect(transaction.payment.updateMany).toHaveBeenCalledTimes(1);
        expect(transaction.payment.update).not.toHaveBeenCalled();
        expect(transaction.$executeRaw).not.toHaveBeenCalled();
        expect(notifications.notifyUsers).not.toHaveBeenCalled();
      },
    );

    /**
     * Test mode captures instantly, so a walkthrough there never reaches this
     * branch. On live money a just-finished checkout is still `authorized`, and
     * 409-ing at that point takes the student's money while leaving the invoice
     * unpaid with nothing to retry it.
     */
    it('captures an authorized payment before crediting it', async () => {
      asUser();
      withInvoice();
      razorpay.fetchPayment.mockResolvedValue({
        order_id: 'order_open',
        status: 'authorized',
        captured: false,
        amount: 6000,
        currency: 'INR',
      });
      transaction.payment.findUnique.mockResolvedValue({
        id: 'payment-1',
        invoiceId: 'invoice-1',
        amount: 6000,
        refundAmount: 0,
        method: 'RAZORPAY',
        status: 'Pending',
      });

      await expect(
        service.verifyPayment({
          razorpay_order_id: 'order_open',
          razorpay_payment_id: 'pay_1',
          razorpay_signature: 'signature',
        }),
      ).resolves.toEqual({
        alreadyProcessed: false,
        refundRequired: false,
        refundAmount: 0,
      });

      expect(razorpay.capturePayment).toHaveBeenCalledWith('pay_1', 6000);
      expect(transaction.payment.updateMany).toHaveBeenCalledTimes(1);
    });

    /**
     * Our capture can lose the race to Razorpay's own async one. Reporting
     * failure there would tell the student their completed payment failed.
     */
    it('credits a payment captured concurrently by Razorpay', async () => {
      asUser();
      withInvoice();
      razorpay.fetchPayment
        .mockResolvedValueOnce({
          order_id: 'order_open',
          status: 'authorized',
          captured: false,
          amount: 6000,
          currency: 'INR',
        })
        .mockResolvedValueOnce({
          order_id: 'order_open',
          status: 'captured',
          captured: true,
          amount: 6000,
          currency: 'INR',
        });
      razorpay.capturePayment.mockRejectedValueOnce({
        error: { description: 'Payment has already been captured' },
      });
      transaction.payment.findUnique.mockResolvedValue({
        id: 'payment-1',
        invoiceId: 'invoice-1',
        amount: 6000,
        refundAmount: 0,
        method: 'RAZORPAY',
        status: 'Pending',
      });

      await expect(
        service.verifyPayment({
          razorpay_order_id: 'order_open',
          razorpay_payment_id: 'pay_1',
          razorpay_signature: 'signature',
        }),
      ).resolves.toEqual({
        alreadyProcessed: false,
        refundRequired: false,
        refundAmount: 0,
      });

      expect(razorpay.fetchPayment).toHaveBeenCalledTimes(2);
      expect(transaction.payment.updateMany).toHaveBeenCalledTimes(1);
    });

    it('refuses to credit when Razorpay will not capture', async () => {
      razorpay.fetchPayment.mockResolvedValue({
        order_id: 'order_open',
        status: 'authorized',
        captured: false,
        amount: 6000,
        currency: 'INR',
      });
      razorpay.capturePayment.mockRejectedValueOnce({
        error: { description: 'Payment could not be captured' },
      });

      await expect(
        service.verifyPayment({
          razorpay_order_id: 'order_open',
          razorpay_payment_id: 'pay_1',
          razorpay_signature: 'signature',
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(transaction.payment.findUnique).not.toHaveBeenCalled();
      expect(transaction.payment.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('recordManualPayment', () => {
    it('clears the balance when no amount is given', async () => {
      const result = await service.recordManualPayment('invoice-1', {
        method: 'CASH',
      });

      expect(transaction.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoiceId: 'invoice-1',
          studentId: 'student-1',
          amount: 6000,
          method: 'CASH',
          status: 'Success',
          reference: null,
        }),
        select: { id: true },
      });
      // Credited in one statement so a concurrent settle cannot read the stale
      // paidAmount — same helper the Razorpay path uses.
      expect(transaction.$executeRaw).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        amount: 6000,
        paidAmount: 10000,
        balanceAmount: 0,
      });
      expect(notifications.notifyUsers).toHaveBeenCalledTimes(1);
      expect(notifications.notifyUsers).toHaveBeenCalledWith(
        ['student-1'],
        'PaymentSuccessful',
        'Payment Successful',
        'Your fee payment of ₹60 has been recorded.',
      );
    });

    it('records a part payment and keeps a reference', async () => {
      const result = await service.recordManualPayment('invoice-1', {
        method: 'UPI',
        amount: 2000,
        reference: '  UPI-9931  ',
      });

      expect(transaction.payment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          amount: 2000,
          method: 'UPI',
          reference: 'UPI-9931',
        }),
        select: { id: true },
      });
      expect(result).toMatchObject({ paidAmount: 6000, balanceAmount: 4000 });
    });

    /**
     * A captured Razorpay payment can only be refunded after the fact, so the
     * excess is recorded. A figure typed in by hand is different: refusing it
     * leaves nothing for the school to hand back.
     */
    it('refuses more than the outstanding balance', async () => {
      await expect(
        service.recordManualPayment('invoice-1', {
          method: 'CASH',
          amount: 6001,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(transaction.payment.create).not.toHaveBeenCalled();
      expect(transaction.$executeRaw).not.toHaveBeenCalled();
    });

    it('refuses an invoice that is already paid', async () => {
      transaction.$queryRaw.mockResolvedValueOnce([
        {
          id: 'invoice-1',
          studentId: 'student-1',
          totalAmount: 10000,
          paidAmount: 10000,
        },
      ]);

      await expect(
        service.recordManualPayment('invoice-1', { method: 'CASH' }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(transaction.payment.create).not.toHaveBeenCalled();
    });
  });

  describe('handleWebhookEvent', () => {
    const sign = (body: string, secret = 'secret') =>
      createHmac('sha256', secret).update(body).digest('hex');

    it('reports a clear 503 when the webhook secret is not configured', async () => {
      config.get.mockImplementation((k: string) =>
        k === 'RAZORPAY_WEBHOOK_SECRET' ? undefined : 'rzp_key',
      );
      const body = Buffer.from(JSON.stringify({ event: 'payment.captured' }));

      await expect(
        service.handleWebhookEvent(body, 'sig'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('rejects an invalid signature', async () => {
      const body = Buffer.from(JSON.stringify({ event: 'payment.captured' }));

      await expect(
        service.handleWebhookEvent(body, 'deadbeef'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('keeps the order Pending after a failed attempt so it can be retried', async () => {
      const body = Buffer.from(
        JSON.stringify({
          event: 'payment.failed',
          payload: { payment: { entity: { order_id: 'order_open' } } },
        }),
      );

      await expect(
        service.handleWebhookEvent(body, sign(body.toString())),
      ).resolves.toEqual({ received: true });

      expect(prisma.payment.updateMany).not.toHaveBeenCalled();
      expect(transaction.payment.updateMany).not.toHaveBeenCalled();
    });

    it('records a refund-required capture without over-crediting the invoice', async () => {
      transaction.payment.findUnique.mockResolvedValue({
        id: 'payment-legacy',
        invoiceId: 'invoice-1',
        amount: 6000,
        refundAmount: 0,
        method: 'RAZORPAY',
        status: 'Failed',
      });
      transaction.$queryRaw.mockResolvedValueOnce([
        { id: 'invoice-1', totalAmount: 10000, paidAmount: 9000 },
      ]);
      const body = Buffer.from(
        JSON.stringify({
          event: 'payment.captured',
          payload: {
            payment: {
              entity: {
                id: 'pay_late',
                order_id: 'order_legacy',
                amount: 6000,
                currency: 'INR',
              },
            },
          },
        }),
      );

      await expect(
        service.handleWebhookEvent(body, sign(body.toString())),
      ).resolves.toEqual({ received: true });

      expect(transaction.payment.update).toHaveBeenCalledWith({
        where: { id: 'payment-legacy' },
        data: { status: 'RefundRequired', refundAmount: 5000 },
      });
      expect(transaction.$executeRaw).toHaveBeenCalledTimes(1);
      expect(notifications.notifyUsers).not.toHaveBeenCalled();
    });

    it('treats a late capture on an expired order as RefundRequired, not Success', async () => {
      transaction.payment.findUnique.mockResolvedValue({
        id: 'payment-expired',
        invoiceId: 'invoice-1',
        studentId: 'student-1',
        amount: 6000,
        refundAmount: 0,
        method: 'RAZORPAY',
        status: 'Failed',
        reference: 'Expired',
      });
      const body = Buffer.from(
        JSON.stringify({
          event: 'payment.captured',
          payload: {
            payment: {
              entity: {
                id: 'pay_late_expired',
                order_id: 'order_expired',
                amount: 6000,
                currency: 'INR',
              },
            },
          },
        }),
      );

      await expect(
        service.handleWebhookEvent(body, sign(body.toString())),
      ).resolves.toEqual({ received: true });

      expect(transaction.payment.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'payment-expired',
          status: 'Failed',
          reference: { not: null },
        },
        data: expect.objectContaining({
          razorpayPaymentId: 'pay_late_expired',
          amount: 6000,
          refundAmount: 6000,
          status: 'RefundRequired',
        }),
      });
      expect(transaction.payment.update).not.toHaveBeenCalled();
      expect(transaction.$executeRaw).not.toHaveBeenCalled();
      expect(notifications.notifyUsers).not.toHaveBeenCalled();
    });

    /**
     * The manual-capture account sends `payment.authorized`, not
     * `payment.captured`, and the app may already be dead by then. Without this
     * branch the money stays held and the authorisation later expires with the
     * invoice untouched.
     */
    it('captures and settles a payment that arrives authorized', async () => {
      asUser();
      transaction.payment.findUnique.mockResolvedValue({
        id: 'payment-1',
        invoiceId: 'invoice-1',
        amount: 6000,
        refundAmount: 0,
        method: 'RAZORPAY',
        status: 'Pending',
      });
      const body = Buffer.from(
        JSON.stringify({
          event: 'payment.authorized',
          payload: {
            payment: {
              entity: {
                id: 'pay_1',
                order_id: 'order_open',
                amount: 6000,
                currency: 'INR',
              },
            },
          },
        }),
      );

      await expect(
        service.handleWebhookEvent(body, sign(body.toString())),
      ).resolves.toEqual({ received: true });

      expect(razorpay.capturePayment).toHaveBeenCalledWith('pay_1', 6000);
      expect(transaction.payment.updateMany).toHaveBeenCalledTimes(1);
      expect(notifications.notifyUsers).toHaveBeenCalledWith(
        ['student-1'],
        'PaymentSuccessful',
        'Payment Successful',
        'Your fee payment of ₹60 has been recorded.',
      );
    });

    it('ignores unrelated event types', async () => {
      const body = Buffer.from(JSON.stringify({ event: 'refund.processed' }));

      await expect(
        service.handleWebhookEvent(body, sign(body.toString())),
      ).resolves.toEqual({ received: true });

      expect(prisma.payment.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('getFeeStructure authorization', () => {
    it('refuses a teacher who does not teach the section', async () => {
      const db = prisma;
      db.auth.findUnique.mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      db.section.findFirst.mockResolvedValue(null);

      // Previously the method took no authId, so any teacher could read any
      // section's fee amounts by changing sectionId.
      await expect(
        service.getFeeStructure('section-9', 'year-1', 'auth-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(db.feeStructure.findUnique).not.toHaveBeenCalled();
    });

    it('allows the section class teacher', async () => {
      const db = prisma;
      db.auth.findUnique.mockResolvedValue({
        userId: 'teacher-1',
        user: { role: 'Teacher' },
      });
      db.section.findFirst.mockResolvedValue({ id: 'section-1' });
      db.feeStructure.findUnique.mockResolvedValue({ id: 'fs-1' });

      await expect(
        service.getFeeStructure('section-1', 'year-1', 'auth-1'),
      ).resolves.toEqual({ id: 'fs-1' });
    });

    it('lets an Admin through without a section lookup', async () => {
      const db = prisma;
      db.auth.findUnique.mockResolvedValue({
        userId: 'admin-1',
        user: { role: 'Admin' },
      });
      db.feeStructure.findUnique.mockResolvedValue({ id: 'fs-1' });

      await expect(
        service.getFeeStructure('section-1', 'year-1', 'auth-1'),
      ).resolves.toEqual({ id: 'fs-1' });

      expect(db.section.findFirst).not.toHaveBeenCalled();
    });

    it('rejects a blank sectionId before querying', async () => {
      const db = prisma;

      // Blank is the shape Prisma drops from a `where` clause entirely.
      await expect(
        service.getFeeStructure('   ', 'year-1', 'auth-1'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(db.auth.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('fee structures', () => {
    it('creates one with the optional fees defaulted to zero', async () => {
      prisma.feeStructure.findUnique.mockResolvedValue(null);
      prisma.feeStructure.create.mockResolvedValue({ id: 'fs-new' });

      await expect(
        service.createFeeStructure({
          sectionId: 'section-1',
          academicYearId: 'year-1',
          tuitionFee: 5_000_000,
        }),
      ).resolves.toEqual({ id: 'fs-new' });

      expect(prisma.feeStructure.create).toHaveBeenCalledWith({
        data: {
          sectionId: 'section-1',
          academicYearId: 'year-1',
          tuitionFee: 5_000_000,
          examFee: 0,
          transportFee: 0,
          hostelFee: 0,
          otherFee: 0,
        },
      });
    });

    // A structure is unique per (section, academic year) and re-creating it
    // would silently replace the amounts every invoice in that section was
    // built from, so the duplicate has to be a refusal, not an upsert.
    it('refuses a second structure for the same section and year', async () => {
      prisma.feeStructure.findUnique.mockResolvedValue({ id: 'fs-existing' });

      await expect(
        service.createFeeStructure({
          sectionId: 'section-1',
          academicYearId: 'year-1',
          tuitionFee: 5_000_000,
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(prisma.feeStructure.create).not.toHaveBeenCalled();
    });

    it('refuses an edit once invoices exist against it', async () => {
      prisma.feeStructure.findUnique.mockResolvedValue({ id: 'fs-1' });
      prisma.invoice.count.mockResolvedValue(3);

      await expect(
        service.updateFeeStructure('fs-1', { tuitionFee: 6_000_000 }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(prisma.feeStructure.update).not.toHaveBeenCalled();
    });

    it('updates while nothing has been billed yet', async () => {
      prisma.feeStructure.findUnique.mockResolvedValue({ id: 'fs-1' });
      prisma.invoice.count.mockResolvedValue(0);
      prisma.feeStructure.update.mockResolvedValue({
        id: 'fs-1',
        tuitionFee: 6_000_000,
      });

      await expect(
        service.updateFeeStructure('fs-1', { tuitionFee: 6_000_000 }),
      ).resolves.toEqual({ id: 'fs-1', tuitionFee: 6_000_000 });

      expect(prisma.feeStructure.update).toHaveBeenCalledWith({
        where: { id: 'fs-1' },
        data: { tuitionFee: 6_000_000 },
      });
    });
  });

  describe('generateInvoices', () => {
    const structure = {
      id: 'fs-1',
      sectionId: 'section-1',
      tuitionFee: 40_000,
      examFee: 2_000,
      transportFee: 0,
      hostelFee: 0,
      otherFee: 3_000,
    };

    it('writes the un-invoiced students in one statement', async () => {
      prisma.feeStructure.findUnique.mockResolvedValue(structure);
      prisma.user.findMany.mockResolvedValue([{ id: 's1' }, { id: 's2' }]);
      prisma.invoice.findMany.mockResolvedValue([{ studentId: 's2' }]);
      prisma.invoice.createMany.mockResolvedValue({ count: 1 });

      await expect(
        service.generateInvoices({
          feeStructureId: 'fs-1',
          dueDate: '2026-11-01',
        }),
      ).resolves.toEqual({
        message: 'Invoices generated for 1 students',
        created: 1,
        skipped: 1,
      });

      // The whole section is one INSERT. A per-row `$transaction` was N round
      // trips held open in a single request, which is what a 100-student
      // generate turned into a 500 on a cold pool.
      expect(prisma.invoice.createMany).toHaveBeenCalledWith({
        data: [
          {
            studentId: 's1',
            feeStructureId: 'fs-1',
            totalAmount: 45_000,
            dueDate: new Date('2026-11-01'),
            description: undefined,
          },
        ],
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(notifications.notifyUsers).toHaveBeenCalledWith(
        ['s1'],
        'FeeDue',
        'Fee Invoice Generated',
        'A new fee invoice of ₹450 is due on 2026-11-01.',
      );
    });

    it('does nothing when every student already has an invoice', async () => {
      prisma.feeStructure.findUnique.mockResolvedValue(structure);
      prisma.user.findMany.mockResolvedValue([{ id: 's1' }]);
      prisma.invoice.findMany.mockResolvedValue([{ studentId: 's1' }]);

      await expect(
        service.generateInvoices({
          feeStructureId: 'fs-1',
          dueDate: '2026-11-01',
        }),
      ).resolves.toEqual({
        message:
          'All students in this section already have an invoice for this fee structure',
        created: 0,
        skipped: 1,
      });

      expect(prisma.invoice.createMany).not.toHaveBeenCalled();
    });
  });

  describe('expireStalePendingPayments', () => {
    it('marks stale unlinked and linked pending payments as Failed', async () => {
      const now = new Date('2026-12-20T12:00:00.000Z');
      prisma.payment.updateMany.mockResolvedValue({ count: 3 });

      await expect(service.expireStalePendingPayments(now)).resolves.toEqual({
        expired: 3,
      });

      expect(prisma.payment.updateMany).toHaveBeenCalledWith({
        where: {
          status: 'Pending',
          OR: [
            {
              razorpayOrderId: null,
              createdAt: { lt: new Date(now.getTime() - 2 * 60 * 1000) },
            },
            {
              razorpayOrderId: { not: null },
              createdAt: { lt: new Date(now.getTime() - 30 * 60 * 1000) },
            },
          ],
        },
        data: {
          status: 'Failed',
          reference: 'Expired',
        },
      });
    });
  });

  describe('voidPendingPayment', () => {
    it('rejects when the invoice does not exist', async () => {
      prisma.invoice.findUnique.mockResolvedValue(null);

      await expect(
        service.voidPendingPayment('missing-invoice'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects when the invoice has no pending payment', async () => {
      prisma.invoice.findUnique.mockResolvedValue({ id: 'invoice-1' });
      prisma.payment.findFirst.mockResolvedValue(null);

      await expect(
        service.voidPendingPayment('invoice-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('voids an open pending payment with the provided reason', async () => {
      prisma.invoice.findUnique.mockResolvedValue({ id: 'invoice-1' });
      prisma.payment.findFirst.mockResolvedValue({
        id: 'payment-pending',
        amount: 9000,
        razorpayOrderId: 'order_old',
      });
      prisma.payment.updateMany.mockResolvedValue({ count: 1 });

      await expect(
        service.voidPendingPayment('invoice-1', {
          reason: 'Balance changed after cash payment',
        }),
      ).resolves.toEqual({
        voided: true,
        paymentId: 'payment-pending',
        invoiceId: 'invoice-1',
        previousAmount: 9000,
        razorpayOrderId: 'order_old',
        reference: 'Balance changed after cash payment',
      });

      expect(prisma.payment.updateMany).toHaveBeenCalledWith({
        where: { id: 'payment-pending', status: 'Pending' },
        data: {
          status: 'Failed',
          reference: 'Balance changed after cash payment',
        },
      });
    });

    it('throws ConflictException if the pending row was settled concurrently', async () => {
      prisma.invoice.findUnique.mockResolvedValue({ id: 'invoice-1' });
      prisma.payment.findFirst.mockResolvedValue({
        id: 'payment-pending',
        amount: 6000,
        razorpayOrderId: 'order_1',
      });
      prisma.payment.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.voidPendingPayment('invoice-1'),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('resolveRefund', () => {
    it('rejects a missing payment', async () => {
      prisma.payment.findUnique.mockResolvedValue(null);

      await expect(
        service.resolveRefund('missing-payment'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects a payment that is not RefundRequired', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        id: 'payment-1',
        invoiceId: 'invoice-1',
        status: 'Success',
        refundAmount: 0,
        reference: null,
      });

      await expect(service.resolveRefund('payment-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('marks a RefundRequired payment as Success and clears refundAmount', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        id: 'payment-refund',
        invoiceId: 'invoice-1',
        status: 'RefundRequired',
        refundAmount: 5000,
        reference: null,
      });
      prisma.payment.updateMany.mockResolvedValue({ count: 1 });

      await expect(
        service.resolveRefund('payment-refund', { reference: 'rfnd_abc123' }),
      ).resolves.toEqual({
        paymentId: 'payment-refund',
        invoiceId: 'invoice-1',
        resolvedRefundAmount: 5000,
        status: 'Success',
        reference: 'rfnd_abc123',
      });

      expect(prisma.payment.updateMany).toHaveBeenCalledWith({
        where: { id: 'payment-refund', status: 'RefundRequired' },
        data: {
          status: 'Success',
          refundAmount: 0,
          reference: 'rfnd_abc123',
        },
      });
    });

    it('throws ConflictException if another admin resolved the refund concurrently', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        id: 'payment-refund',
        invoiceId: 'invoice-1',
        status: 'RefundRequired',
        refundAmount: 5000,
        reference: null,
      });
      prisma.payment.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.resolveRefund('payment-refund'),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
