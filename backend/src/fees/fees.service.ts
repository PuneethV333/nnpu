import { LoggerService } from '@/logger/logger.service';
import { PrismaService } from '@/prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CreateFeeStructureDto } from './dto/create-fee-structure.dto';
import { UpdateFeeStructureDto } from './dto/update-fee-structure.dto';
import { GenerateInvoicesDto } from './dto/generate-invoices.dto';
import { RazorpayService } from './razorpay.service';
import {
  Prisma,
  NotificationType,
  PaymentMethod,
  PaymentStatus,
} from '@/generated/prisma';
import { NotificationService } from '@/notification/notification.service';
import { ConfigService } from '@nestjs/config';
import { HandleRazorpayWebhookDto } from './dto/handle-razorpay-webhook.dto';
import { RecordManualPaymentDto } from './dto/record-manual-payment.dto';
import { VoidPendingPaymentDto } from './dto/void-pending-payment.dto';
import { ResolveRefundDto } from './dto/resolve-refund.dto';
import { createHmac, timingSafeEqual } from 'crypto';
import { StudentInvoice, StudentInvoices } from './type/studentInvoice.type';
import { RazorpayWebhookEvent } from './type/razorpay-webhook.type';
import { assertSectionAccess } from '@/common/utils/section-students.util';
import { AttendanceRedisService } from '@/redis/redis.service';
import { STUDENT_PERFORMANCE_CACHE_PREFIX } from '@/common/utils/cache-keys';
import { AppConstants } from '@/common/constants/app.constants';
import { resolveAuthIdentity } from '@/common/utils/auth-identity.util';
import type { UserRef } from '@/auth/types/auth-user.type';

type ConfirmPaymentResult = {
  alreadyProcessed: boolean;
  invoiceId: string;
  refundAmount: number;
  studentId: string;
  amountApplied: number;
};

@Injectable()
export class FeesService {
  constructor(
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
    private readonly razorpay: RazorpayService,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly constants: AppConstants,
    private readonly redis: AttendanceRedisService,
  ) {}

  private formatAmount(paise: number): string {
    return (paise / 100).toLocaleString('en-IN', {
      minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }

  private notifyPaymentSuccess(studentId: string, amountPaise: number): void {
    const formattedAmount = this.formatAmount(amountPaise);
    void this.notifications.notifyUsers(
      [studentId],
      NotificationType.PaymentSuccessful,
      'Payment Successful',
      `Your fee payment of ₹${formattedAmount} has been recorded.`,
    );
  }

  async createFeeStructure(dto: CreateFeeStructureDto) {
    this.logger.log('[create-fee-structure]');

    const existing = await this.prisma.feeStructure.findUnique({
      where: {
        sectionId_academicYearId: {
          sectionId: dto.sectionId,
          academicYearId: dto.academicYearId,
        },
      },
    });

    if (existing) {
      throw new ConflictException(
        'A fee structure already exists for this section and academic year',
      );
    }

    return this.prisma.feeStructure.create({
      data: {
        sectionId: dto.sectionId,
        academicYearId: dto.academicYearId,
        tuitionFee: dto.tuitionFee,
        examFee: dto.examFee ?? 0,
        transportFee: dto.transportFee ?? 0,
        hostelFee: dto.hostelFee ?? 0,
        otherFee: dto.otherFee ?? 0,
      },
    });
  }

  async getFeeStructure(
    sectionId: string,
    academicYearId: string,
    userRef: UserRef,
  ) {
    this.logger.log('[get-fee-structure]');

    // Previously this method took no caller reference at all, so there was
    // nothing to authorize against and `@Roles('Admin','Teacher')` at the route
    // was the only thing standing between any teacher and any section's fee
    // amounts. Every other teacher-facing endpoint scopes through this same
    // helper.
    await assertSectionAccess(this.prisma, sectionId, userRef);

    const feeStructure = await this.prisma.feeStructure.findUnique({
      where: {
        sectionId_academicYearId: { sectionId, academicYearId },
      },
    });

    if (!feeStructure) {
      throw new NotFoundException('Fee structure not found');
    }

    return feeStructure;
  }

  async updateFeeStructure(id: string, dto: UpdateFeeStructureDto) {
    this.logger.log('[update-fee-structure]');

    const feeStructure = await this.prisma.feeStructure.findUnique({
      where: { id },
    });

    if (!feeStructure) {
      throw new NotFoundException('Fee structure not found');
    }

    const invoiceCount = await this.prisma.invoice.count({
      where: { feeStructureId: id },
    });

    if (invoiceCount > 0) {
      throw new BadRequestException(
        'Cannot modify a fee structure that already has invoices generated against it — create a new fee structure instead',
      );
    }

    return this.prisma.feeStructure.update({
      where: { id },
      data: dto,
    });
  }

  async generateInvoices(dto: GenerateInvoicesDto) {
    this.logger.log('[generate-invoices]');

    const feeStructure = await this.prisma.feeStructure.findUnique({
      where: { id: dto.feeStructureId },
    });

    if (!feeStructure) {
      throw new NotFoundException('Fee structure not found');
    }

    const totalAmount =
      feeStructure.tuitionFee +
      feeStructure.examFee +
      feeStructure.transportFee +
      feeStructure.hostelFee +
      feeStructure.otherFee;

    const students = await this.prisma.user.findMany({
      where: {
        sectionId: feeStructure.sectionId,
        role: 'Student',
        isActive: true,
      },
      select: { id: true },
    });

    if (students.length === 0) {
      throw new BadRequestException('No active students found in this section');
    }

    const alreadyInvoiced = await this.prisma.invoice.findMany({
      where: {
        feeStructureId: dto.feeStructureId,
        studentId: { in: students.map((s) => s.id) },
      },
      select: { studentId: true },
    });
    const alreadyInvoicedIds = new Set(alreadyInvoiced.map((i) => i.studentId));

    const toInvoice = students.filter((s) => !alreadyInvoicedIds.has(s.id));

    if (toInvoice.length === 0) {
      return {
        message:
          'All students in this section already have an invoice for this fee structure',
        created: 0,
        skipped: students.length,
      };
    }

    try {
      // One INSERT for the whole section instead of N statements inside a batch
      // transaction. Both are all-or-nothing, but the per-row form holds N round
      // trips open inside a single request — on a cold pool against a 100-student
      // section that is what surfaced as a 500, and it is why the client now
      // waits five minutes instead of fifteen seconds.
      await this.prisma.invoice.createMany({
        data: toInvoice.map((student) => ({
          studentId: student.id,
          feeStructureId: dto.feeStructureId,
          totalAmount,
          dueDate: new Date(dto.dueDate),
          description: dto.description,
        })),
      });
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') {
        throw new ConflictException(
          'one or more students were invoiced concurrently - please retry',
        );
      }
      throw err;
    }

    await this.redis.delPattern(STUDENT_PERFORMANCE_CACHE_PREFIX);

    const formattedAmount = this.formatAmount(totalAmount);

    void this.notifications.notifyUsers(
      toInvoice.map((s) => s.id),
      NotificationType.FeeDue,
      'Fee Invoice Generated',
      `A new fee invoice of ₹${formattedAmount} is due on ${dto.dueDate}.`,
    );

    return {
      message: `Invoices generated for ${toInvoice.length} students`,
      created: toInvoice.length,
      skipped: alreadyInvoicedIds.size,
    };
  }

  async getInvoicesForStudent(studentId: string): Promise<StudentInvoices> {
    const invoices = await this.prisma.invoice.findMany({
      where: { studentId },
      relationLoadStrategy: 'join',
      include: {
        feeStructure: true,
        payments: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return invoices.map((invoice): StudentInvoice => ({
      id: invoice.id,
      dueDate: invoice.dueDate,
      status: invoice.status,

      totalAmount: invoice.totalAmount,
      paidAmount: invoice.paidAmount,
      balanceAmount: invoice.totalAmount - invoice.paidAmount,

      description: invoice.description,

      feeBreakdown: {
        tuition: invoice.feeStructure.tuitionFee,
        exam: invoice.feeStructure.examFee,
        transport: invoice.feeStructure.transportFee,
        hostel: invoice.feeStructure.hostelFee,
        other: invoice.feeStructure.otherFee,
      },

      payments:
        (
          invoice.payments as unknown as Array<{
            id: string;
            amount: number;
            refundAmount: number;
            method: PaymentMethod;
            status: PaymentStatus;
            reference: string | null;
            paidAt: Date | null;
          }>
        )?.map((payment) => ({
          id: payment.id,
          amount: payment.amount,
          refundAmount: payment.refundAmount,
          method: payment.method,
          status: payment.status,
          reference: payment.reference,
          paidAt: payment.paidAt,
        })) ?? [],
    }));
  }

  async getInvoicesForStudentByAuth(userRef: UserRef) {
    const { userId } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );
    return this.getInvoicesForStudent(userId);
  }

  async getInvoice(id: string, userRef: UserRef) {
    this.logger.log('[get-invoice]');
    const { userId, role } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );

    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      relationLoadStrategy: 'join',
      include: {
        feeStructure: true,
        payments: true,
        student: { select: { id: true, details: true } },
      },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    const isSelf = invoice.studentId === userId;
    const isAdmin = role === 'Admin';

    if (!isSelf && !isAdmin) {
      throw new ForbiddenException('You are not allowed to view this invoice');
    }

    return invoice;
  }

  async createPaymentOrder(invoiceId: string, userRef: UserRef) {
    const { userId, role } = await resolveAuthIdentity(
      this.prisma,
      userRef,
      'user not found',
    );
    const razorpayKey = this.config.get<string>('RAZORPAY_KEY_ID');

    if (!razorpayKey) {
      throw new ServiceUnavailableException(
        'Razorpay is not configured on this server',
      );
    }

    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      relationLoadStrategy: 'join',
      include: { student: true },
    });

    if (!invoice) {
      throw new NotFoundException('invoice not found');
    }

    const isSelf = invoice.studentId === userId;
    if (!isSelf && role !== 'Admin') {
      throw new ForbiddenException('Cannot pay for another student');
    }

    type OrderPlan =
      | { kind: 'reuse'; orderId: string; amount: number }
      | { kind: 'create'; paymentId: string; amount: number };

    let orderPlan: OrderPlan;
    try {
      orderPlan = await this.prisma.$transaction(async (tx) => {
        const invoiceRows = await tx.$queryRaw<
          Array<{
            id: string;
            studentId: string;
            totalAmount: number;
            paidAmount: number;
          }>
        >`
          SELECT "id", "studentId", "totalAmount", "paidAmount"
          FROM "Invoice"
          WHERE "id" = ${invoiceId}
          FOR UPDATE
        `;
        const currentInvoice = invoiceRows[0];

        if (!currentInvoice) {
          throw new NotFoundException('invoice not found');
        }

        if (currentInvoice.studentId !== userId && role !== 'Admin') {
          throw new ForbiddenException('Cannot pay for another student');
        }

        const pendingAmount =
          currentInvoice.totalAmount - currentInvoice.paidAmount;
        if (pendingAmount <= 0) {
          throw new BadRequestException('Invoice is already fully paid');
        }

        const openPayment = await tx.payment.findFirst({
          where: { invoiceId, status: 'Pending' },
          orderBy: { createdAt: 'desc' },
        });

        if (openPayment) {
          if (this.isPendingPaymentStale(openPayment, new Date())) {
            await tx.payment.updateMany({
              where: { id: openPayment.id, status: 'Pending' },
              data: {
                status: 'Failed',
                reference: openPayment.reference ?? 'Expired',
              },
            });
            this.logger.warn(
              `[payment-order] expired stale pending payment ${openPayment.id} for invoice ${invoiceId}`,
            );
          } else {
            if (openPayment.amount !== pendingAmount) {
              throw new ConflictException(
                'An open payment order has a different balance. Contact an administrator before retrying.',
              );
            }

            if (
              openPayment.method !== 'RAZORPAY' ||
              !openPayment.razorpayOrderId
            ) {
              throw new ConflictException(
                'A payment order is being prepared. Retry shortly, or contact an administrator if it remains unavailable.',
              );
            }

            this.logger.log(
              `[payment-order] reusing open order ${openPayment.razorpayOrderId} for invoice ${invoiceId}`,
            );
            return {
              kind: 'reuse',
              orderId: openPayment.razorpayOrderId,
              amount: openPayment.amount,
            } as const;
          }
        }

        // Older deployments marked payment attempts Failed and then issued a
        // second order. Those Razorpay orders are still retryable when the
        // amount still matches and they were not explicitly expired/voided.
        const retryablePayment = await tx.payment.findFirst({
          where: {
            invoiceId,
            method: 'RAZORPAY',
            status: 'Failed',
            razorpayOrderId: { not: null },
            amount: pendingAmount,
            reference: null,
          },
          orderBy: { createdAt: 'desc' },
        });

        if (retryablePayment) {
          if (retryablePayment.amount !== pendingAmount) {
            throw new ConflictException(
              'A previous Razorpay order is still open for a different balance. Contact an administrator before retrying.',
            );
          }

          const reactivated = await tx.payment.updateMany({
            where: { id: retryablePayment.id, status: 'Failed' },
            data: { status: 'Pending' },
          });

          if (reactivated.count === 1) {
            return {
              kind: 'reuse',
              orderId: retryablePayment.razorpayOrderId as string,
              amount: retryablePayment.amount,
            } as const;
          }

          const concurrentlyOpenedPayment = await tx.payment.findFirst({
            where: { invoiceId, status: 'Pending' },
            orderBy: { createdAt: 'desc' },
          });

          if (
            concurrentlyOpenedPayment?.method === 'RAZORPAY' &&
            concurrentlyOpenedPayment.razorpayOrderId &&
            concurrentlyOpenedPayment.amount === pendingAmount
          ) {
            return {
              kind: 'reuse',
              orderId: concurrentlyOpenedPayment.razorpayOrderId,
              amount: concurrentlyOpenedPayment.amount,
            } as const;
          }

          throw new ConflictException(
            'A payment order is being prepared. Retry shortly.',
          );
        }

        // Reserve the invoice's unique Pending slot before contacting Razorpay.
        // The invoice row lock serializes concurrent requests, preventing two
        // provider orders from being minted by simultaneous button clicks.
        const reservation = await tx.payment.create({
          data: {
            invoiceId,
            method: 'RAZORPAY',
            studentId: currentInvoice.studentId,
            amount: pendingAmount,
            status: 'Pending',
          },
        });

        return {
          kind: 'create',
          paymentId: reservation.id,
          amount: pendingAmount,
        } as const;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException(
          'Another payment order is being created for this invoice. Retry shortly.',
        );
      }
      throw error;
    }

    if (orderPlan.kind === 'reuse') {
      return {
        orderId: orderPlan.orderId,
        amount: orderPlan.amount,
        currency: 'INR',
        key: razorpayKey,
      };
    }

    this.logger.log(
      `[payment-order] Calling Razorpay createOrder for invoice ${invoiceId}, amount: ${orderPlan.amount}`,
    );
    let order: Awaited<ReturnType<RazorpayService['createOrder']>>;
    try {
      order = await this.razorpay.createOrder(
        orderPlan.amount,
        `inv_${invoiceId}`,
      );
      this.logger.debug(`[payment-order] Razorpay order created: ${order.id}`);
    } catch (error) {
      const statusCode = (error as { statusCode?: number })?.statusCode;
      if (
        typeof statusCode === 'number' &&
        statusCode >= 400 &&
        statusCode < 500
      ) {
        await this.prisma.payment.updateMany({
          where: {
            id: orderPlan.paymentId,
            status: 'Pending',
            razorpayOrderId: null,
          },
          data: { status: 'Failed' },
        });
      } else {
        this.logger.error(
          `[payment-order] Razorpay order creation outcome is uncertain for invoice ${invoiceId}; keeping the reservation open`,
          error instanceof Error ? error.stack : String(error),
        );
      }
      throw error;
    }

    const linkedOrder = await this.prisma.payment.updateMany({
      where: {
        id: orderPlan.paymentId,
        status: 'Pending',
        razorpayOrderId: null,
      },
      data: { razorpayOrderId: order.id },
    });

    if (linkedOrder.count !== 1) {
      this.logger.error(
        `[payment-order] created Razorpay order ${order.id} but could not link it to invoice ${invoiceId}`,
      );
      throw new ServiceUnavailableException(
        'The payment order could not be saved. Contact an administrator before retrying.',
      );
    }

    return {
      orderId: order.id,
      amount: orderPlan.amount,
      currency: 'INR',
      key: razorpayKey,
    };
  }

  /**
   * Records money collected outside Razorpay — cash at the counter, a UPI
   * transfer, a cheque — and credits the invoice in the same transaction.
   *
   * The `Payment` row is written here rather than in the app so the invoice and
   * its payment history can never disagree, and so a cash receipt shows up in
   * the same list as an online one. `amount` defaults to the outstanding balance
   * because that is what the counter collects in the normal case; a partial
   * amount is allowed for part payments.
   */
  async recordManualPayment(invoiceId: string, dto: RecordManualPaymentDto) {
    const { studentId, ...response } = await this.prisma.$transaction(
      async (tx) => {
        const invoiceRows = await tx.$queryRaw<
          Array<{
            id: string;
            studentId: string;
            totalAmount: number;
            paidAmount: number;
          }>
        >`
          SELECT "id", "studentId", "totalAmount", "paidAmount"
          FROM "Invoice"
          WHERE "id" = ${invoiceId}
          FOR UPDATE
        `;
        const invoice = invoiceRows[0];
        if (!invoice) {
          throw new NotFoundException('invoice not found');
        }

        const balance = invoice.totalAmount - invoice.paidAmount;
        if (balance <= 0) {
          throw new ConflictException('Invoice is already fully paid');
        }

        const amount = dto.amount ?? balance;
        if (amount > balance) {
          // Unlike a captured Razorpay payment, which has already happened and can
          // only be refunded, this is entered by hand: refuse it and let the clerk
          // correct the figure instead of recording money the school must hand back.
          throw new BadRequestException(
            `Amount is more than the outstanding balance (${balance} paise)`,
          );
        }

        const payment = await tx.payment.create({
          data: {
            invoiceId: invoice.id,
            studentId: invoice.studentId,
            amount,
            method: dto.method,
            status: 'Success',
            reference: dto.reference?.trim() || null,
            paidAt: new Date(),
          },
          select: { id: true },
        });

        await this.creditInvoice(tx, invoice.id, amount);

        return {
          studentId: invoice.studentId,
          paymentId: payment.id,
          invoiceId: invoice.id,
          method: dto.method,
          amount,
          totalAmount: invoice.totalAmount,
          paidAmount: invoice.paidAmount + amount,
          balanceAmount: balance - amount,
        };
      },
    );

    await this.redis.delPattern(STUDENT_PERFORMANCE_CACHE_PREFIX);

    this.notifyPaymentSuccess(studentId, response.amount);
    return response;
  }

  private isPendingPaymentStale(
    payment: { razorpayOrderId: string | null; createdAt?: Date | null },
    now: Date,
  ): boolean {
    if (!(payment.createdAt instanceof Date)) {
      return false;
    }
    const ttlMs = payment.razorpayOrderId
      ? this.constants.linkedPendingTtlMs
      : this.constants.unlinkedPendingTtlMs;
    return now.getTime() - payment.createdAt.getTime() >= ttlMs;
  }

  /**
   * Expires stale Pending payments so stuck Razorpay reservations (timeout/5xx
   * leaving `razorpayOrderId: null`) or abandoned open orders cannot deadlock
   * an invoice indefinitely.
   */
  async expireStalePendingPayments(now: Date = new Date()) {
    const unlinkedCutoff = new Date(
      now.getTime() - this.constants.unlinkedPendingTtlMs,
    );
    const linkedCutoff = new Date(
      now.getTime() - this.constants.linkedPendingTtlMs,
    );

    const result = await this.prisma.payment.updateMany({
      where: {
        status: 'Pending',
        OR: [
          { razorpayOrderId: null, createdAt: { lt: unlinkedCutoff } },
          { razorpayOrderId: { not: null }, createdAt: { lt: linkedCutoff } },
        ],
      },
      data: {
        status: 'Failed',
        reference: 'Expired',
      },
    });

    if (result.count > 0) {
      this.logger.log(
        `[fees] expired ${result.count} stale pending payment(s)`,
      );
    }

    return { expired: result.count };
  }

  /**
   * Admin escape hatch to clear a Pending payment on an invoice immediately
   * (for example, when an open Razorpay order's amount no longer matches after
   * a partial counter payment, or when order creation timed out).
   */
  async voidPendingPayment(invoiceId: string, dto: VoidPendingPaymentDto = {}) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      select: { id: true },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    const pending = await this.prisma.payment.findFirst({
      where: { invoiceId, status: 'Pending' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, amount: true, razorpayOrderId: true },
    });
    if (!pending) {
      throw new NotFoundException('No pending payment found for this invoice');
    }

    const reference = dto.reason?.trim() || 'Voided by admin';
    const updated = await this.prisma.payment.updateMany({
      where: { id: pending.id, status: 'Pending' },
      data: { status: 'Failed', reference },
    });
    if (updated.count === 0) {
      throw new ConflictException(
        'Pending payment was already settled or cleared',
      );
    }

    this.logger.log(
      `[fees] voided pending payment ${pending.id} for invoice ${invoiceId}`,
    );

    return {
      voided: true,
      paymentId: pending.id,
      invoiceId,
      previousAmount: pending.amount,
      razorpayOrderId: pending.razorpayOrderId,
      reference,
    };
  }

  /**
   * Marks a `RefundRequired` payment as resolved after the school has issued
   * the refund (via Razorpay dashboard or offline), clearing `refundAmount` so
   * subsequent verification checks no longer report an open refund.
   */
  async resolveRefund(paymentId: string, dto: ResolveRefundDto = {}) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        invoiceId: true,
        status: true,
        refundAmount: true,
        reference: true,
      },
    });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    if (payment.status !== 'RefundRequired') {
      throw new ConflictException(
        'Only payments with status RefundRequired can be resolved',
      );
    }

    const resolvedReference = dto.reference?.trim() || payment.reference;
    const updated = await this.prisma.payment.updateMany({
      where: { id: paymentId, status: 'RefundRequired' },
      data: {
        status: 'Success',
        refundAmount: 0,
        reference: resolvedReference,
      },
    });
    if (updated.count === 0) {
      throw new ConflictException('Payment refund was already resolved');
    }

    this.logger.log(
      `[fees] resolved refund of ${payment.refundAmount} paise for payment ${paymentId} (invoice ${payment.invoiceId})`,
    );

    return {
      paymentId: payment.id,
      invoiceId: payment.invoiceId,
      resolvedRefundAmount: payment.refundAmount,
      status: 'Success' as const,
      reference: resolvedReference,
    };
  }

  async verifyPayment(payload: HandleRazorpayWebhookDto) {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      payload;

    const isValid = this.razorpay.verifyPaymentSignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    );
    if (!isValid) {
      this.logger.error('Razorpay signature verification failed');
      throw new BadRequestException('Invalid signature');
    }

    const providerPayment =
      await this.razorpay.fetchPayment(razorpay_payment_id);
    const capturedAmount = Number(providerPayment.amount);

    if (
      providerPayment.order_id !== razorpay_order_id ||
      providerPayment.currency !== 'INR' ||
      !Number.isSafeInteger(capturedAmount) ||
      capturedAmount <= 0
    ) {
      throw new BadRequestException(
        'Razorpay payment details do not match the payment order',
      );
    }

    const settledAmount = await this.ensureCaptured(
      razorpay_payment_id,
      providerPayment.status,
      capturedAmount,
    );

    const result = await this.confirmPayment(
      razorpay_order_id,
      {
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
      },
      settledAmount,
    );

    if (result.alreadyProcessed) {
      this.logger.log(
        `Payment ${razorpay_payment_id} already processed — skipping`,
      );
      return {
        alreadyProcessed: true,
        refundRequired: result.refundAmount > 0,
        refundAmount: result.refundAmount,
      };
    }

    if (result.refundAmount > 0) {
      this.logger.warn(
        `[payment] captured payment ${razorpay_payment_id} for invoice ${result.invoiceId} requires a refund of ${result.refundAmount} paise`,
      );
      return {
        alreadyProcessed: false,
        refundRequired: true,
        refundAmount: result.refundAmount,
      };
    }

    this.logger.log(
      `Payment successful: ${razorpay_payment_id} for invoice ${result.invoiceId}`,
    );
    return {
      alreadyProcessed: false,
      refundRequired: false,
      refundAmount: 0,
    };
  }

  /**
   * Returns the amount that is actually captured, capturing it first if Razorpay
   * only authorised it.
   *
   * Razorpay's automatic capture is asynchronous and conditional on the
   * account's capture setting. In test mode it is effectively instant, so this
   * path never runs in a test-mode walkthrough — but on the first real payment a
   * just-completed checkout is routinely still `authorized`, and the old code
   * threw 409 "not captured yet" at that point. The student's money is already
   * gone by then, the invoice is not, and nothing retries. Capturing here makes
   * the settle step independent of the dashboard setting.
   */
  private async ensureCaptured(
    razorpayPaymentId: string,
    status: string | undefined,
    authorizedAmount: number,
  ): Promise<number> {
    if (status === 'captured') {
      return authorizedAmount;
    }

    if (status !== 'authorized') {
      throw new ConflictException(
        `Razorpay payment is ${status ?? 'in an unknown state'}, not captured`,
      );
    }

    let capturedAmount: number;
    try {
      const captured = await this.razorpay.capturePayment(
        razorpayPaymentId,
        authorizedAmount,
      );
      capturedAmount = Number(captured.amount);
      this.logger.warn(
        `[payment] captured ${razorpayPaymentId} explicitly — auto-capture had not run`,
      );
    } catch (error) {
      this.logger.error(
        `[payment] capture failed for ${razorpayPaymentId}: ${
          (error as { error?: { description?: string } })?.error?.description ??
          (error as Error)?.message ??
          'unknown error'
        }`,
      );

      // Razorpay's own capture can win the race between the read above and this
      // call, and capturing an already-captured payment is an error there — the
      // same "already captured" the caller would otherwise be told about a
      // payment that did in fact succeed. Re-read before declaring failure.
      const settledAmount = await this.readCapturedAmount(razorpayPaymentId);
      if (settledAmount !== null) {
        this.logger.warn(
          `[payment] ${razorpayPaymentId} was captured concurrently — using the settled amount`,
        );
        return settledAmount;
      }

      throw new ConflictException(
        'Razorpay could not capture this payment. If the amount left the account, contact the office — the invoice is still unpaid.',
      );
    }

    if (!Number.isSafeInteger(capturedAmount) || capturedAmount <= 0) {
      throw new ConflictException(
        'Razorpay returned an unusable captured amount',
      );
    }

    return capturedAmount;
  }

  /** The amount, if Razorpay reports this payment as captured right now. */
  private async readCapturedAmount(
    razorpayPaymentId: string,
  ): Promise<number | null> {
    try {
      const payment = await this.razorpay.fetchPayment(razorpayPaymentId);
      const amount = Number(payment.amount);
      return payment.status === 'captured' &&
        Number.isSafeInteger(amount) &&
        amount > 0
        ? amount
        : null;
    } catch {
      // The re-read is a second opinion, not a requirement: if it also fails,
      // the original capture error is the one worth reporting.
      return null;
    }
  }

  /**
   * Locks the invoice before claiming the captured payment so different orders
   * for the same invoice settle serially. Any amount above the remaining balance
   * is recorded as requiring a refund rather than over-crediting the invoice.
   */
  private async confirmPayment(
    razorpayOrderId: string,
    providerFields: { razorpayPaymentId: string; razorpaySignature?: string },
    capturedAmount: number,
  ): Promise<ConfirmPaymentResult> {
    const result = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { razorpayOrderId },
      });
      if (!payment) throw new NotFoundException('Payment record not found');
      if (payment.method !== 'RAZORPAY') {
        throw new ConflictException('Payment order is not a Razorpay payment');
      }

      const invoiceRows = await tx.$queryRaw<
        Array<{
          id: string;
          studentId: string;
          totalAmount: number;
          paidAmount: number;
        }>
      >`
        SELECT "id", "studentId", "totalAmount", "paidAmount"
        FROM "Invoice"
        WHERE "id" = ${payment.invoiceId}
        FOR UPDATE
      `;
      const invoice = invoiceRows[0];
      if (!invoice) throw new NotFoundException('Invoice not found');
      const studentId = invoice.studentId || payment.studentId;

      if (payment.status === 'Success' || payment.status === 'RefundRequired') {
        return {
          alreadyProcessed: true,
          invoiceId: payment.invoiceId,
          refundAmount: payment.refundAmount,
          studentId,
          amountApplied: 0,
        };
      }

      // An expiry/void writes a Failed row with an explanatory reference.
      // Such an order was deliberately closed; a late Razorpay capture on it
      // must be refunded, never credited to the invoice as a success.
      const wasClosed =
        payment.status === 'Failed' &&
        payment.reference !== null &&
        payment.reference !== undefined;

      if (wasClosed) {
        const claim = await tx.payment.updateMany({
          where: {
            id: payment.id,
            status: 'Failed',
            reference: { not: null },
          },
          data: {
            ...providerFields,
            amount: capturedAmount,
            refundAmount: capturedAmount,
            status: 'RefundRequired',
            paidAt: new Date(),
          },
        });

        if (claim.count === 0) {
          const currentPayment = await tx.payment.findUnique({
            where: { id: payment.id },
            select: { refundAmount: true },
          });
          return {
            alreadyProcessed: true,
            invoiceId: payment.invoiceId,
            refundAmount: currentPayment?.refundAmount ?? 0,
            studentId,
            amountApplied: 0,
          };
        }

        return {
          alreadyProcessed: false,
          invoiceId: payment.invoiceId,
          refundAmount: capturedAmount,
          studentId,
          amountApplied: 0,
        };
      }

      const claim = await tx.payment.updateMany({
        where: {
          id: payment.id,
          OR: [{ status: 'Pending' }, { status: 'Failed', reference: null }],
        },
        data: {
          ...providerFields,
          amount: capturedAmount,
          refundAmount: 0,
          status: 'Success',
          paidAt: new Date(),
          reference: null,
        },
      });

      if (claim.count === 0) {
        const currentPayment = await tx.payment.findUnique({
          where: { id: payment.id },
          select: { status: true, reference: true, refundAmount: true },
        });

        // The row may have been voided/expired between the read and the claim.
        if (
          currentPayment?.status === 'Failed' &&
          currentPayment.reference !== null &&
          currentPayment.reference !== undefined
        ) {
          const closedClaim = await tx.payment.updateMany({
            where: {
              id: payment.id,
              status: 'Failed',
              reference: { not: null },
            },
            data: {
              ...providerFields,
              amount: capturedAmount,
              refundAmount: capturedAmount,
              status: 'RefundRequired',
              paidAt: new Date(),
            },
          });
          if (closedClaim.count === 1) {
            return {
              alreadyProcessed: false,
              invoiceId: payment.invoiceId,
              refundAmount: capturedAmount,
              studentId,
              amountApplied: 0,
            };
          }
        }

        return {
          alreadyProcessed: true,
          invoiceId: payment.invoiceId,
          refundAmount: currentPayment?.refundAmount ?? 0,
          studentId,
          amountApplied: 0,
        };
      }

      const amountToApply = Math.min(
        capturedAmount,
        Math.max(invoice.totalAmount - invoice.paidAmount, 0),
      );
      const refundAmount = capturedAmount - amountToApply;

      await this.creditInvoice(tx, invoice.id, amountToApply);

      if (refundAmount > 0) {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: 'RefundRequired', refundAmount },
        });
      }

      return {
        alreadyProcessed: false,
        invoiceId: payment.invoiceId,
        refundAmount,
        studentId,
        amountApplied: amountToApply,
      };
    });

    if (!result.alreadyProcessed && result.amountApplied > 0) {
      await this.redis.delPattern(STUDENT_PERFORMANCE_CACHE_PREFIX);
    }

    if (
      !result.alreadyProcessed &&
      result.refundAmount === 0 &&
      result.amountApplied > 0
    ) {
      this.notifyPaymentSuccess(result.studentId, result.amountApplied);
    }

    return result;
  }

  /**
   * Credits an invoice by `amount` in paise and derives its status from the new
   * balance, in one statement so two concurrent settles cannot both read the old
   * `paidAmount`. Shared by the Razorpay settle path and manual entry — the two
   * differ only in where the money came from, not in how the invoice moves.
   */
  private async creditInvoice(
    tx: Prisma.TransactionClient,
    invoiceId: string,
    amount: number,
  ): Promise<void> {
    const updated = await tx.$executeRaw`
      UPDATE "Invoice"
      SET "paidAmount" = LEAST("totalAmount", "paidAmount" + ${amount}),
          "status" = CASE
            WHEN LEAST("totalAmount", "paidAmount" + ${amount}) >= "totalAmount"
            THEN 'Paid'::"InvoiceStatus"
            WHEN "paidAmount" + ${amount} > 0
            THEN 'Partial'::"InvoiceStatus"
            ELSE 'Pending'::"InvoiceStatus"
          END,
          "updatedAt" = NOW()
      WHERE "id" = ${invoiceId}
    `;

    if (updated === 0) {
      throw new NotFoundException('Invoice not found');
    }
  }

  async handleWebhookEvent(rawBody: Buffer, signature: string) {
    this.logger.log('[razorpay-webhook] received');

    const webhookSecret = this.config.get<string>('RAZORPAY_WEBHOOK_SECRET');

    // Optional in Joi (so boot does not fail without it) but unusable here.
    // Previously it was asserted with `!` and fed straight into createHmac,
    // which threw a TypeError and surfaced as an opaque 500 on every delivery.
    if (!webhookSecret) {
      this.logger.error(
        '[razorpay-webhook] RAZORPAY_WEBHOOK_SECRET is not configured',
      );
      throw new ServiceUnavailableException(
        'Razorpay webhook is not configured on this server',
      );
    }

    const expectedSignature = createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest();
    const providedSignature =
      typeof signature === 'string' && /^[a-f0-9]{64}$/i.test(signature)
        ? Buffer.from(signature, 'hex')
        : Buffer.alloc(0);

    if (
      expectedSignature.length !== providedSignature.length ||
      !timingSafeEqual(expectedSignature, providedSignature)
    ) {
      this.logger.error('[razorpay-webhook] invalid signature');
      throw new BadRequestException('Invalid webhook signature');
    }

    const event = JSON.parse(rawBody.toString('utf8')) as RazorpayWebhookEvent;

    // A failed event describes one payment attempt, not the order. Razorpay
    // keeps the order available for another attempt, so leave its local slot
    // Pending and reuse that same order on retry.
    if (event.event === 'payment.failed') {
      const failedOrderId = event.payload?.payment?.entity?.order_id;
      if (failedOrderId) {
        this.logger.warn(
          `[razorpay-webhook] payment attempt failed for order ${failedOrderId}; keeping the order open for retry`,
        );
      }
      return { received: true };
    }

    // `payment.authorized` is what a manual-capture account sends instead of
    // `payment.captured`. Ignoring it left the money merely held: nothing else
    // captures, so the authorisation expires and the invoice never settles —
    // and this is the only event that arrives when the app is killed after
    // checkout. Treat it as "capture, then settle".
    const isAuthorizedEvent = event.event === 'payment.authorized';

    if (event.event !== 'payment.captured' && !isAuthorizedEvent) {
      this.logger.log(`[razorpay-webhook] ignoring event type: ${event.event}`);
      return { received: true };
    }

    const paymentEntity = event.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id;
    const paymentId = paymentEntity?.id;
    const authorizedAmount = paymentEntity?.amount;

    if (
      !orderId ||
      !paymentId ||
      typeof authorizedAmount !== 'number' ||
      !Number.isSafeInteger(authorizedAmount) ||
      authorizedAmount <= 0 ||
      paymentEntity?.currency !== 'INR'
    ) {
      this.logger.error(
        '[razorpay-webhook] malformed captured payment payload',
      );
      throw new BadRequestException('Malformed Razorpay payment event');
    }

    // Throws on failure, which answers non-2xx on purpose: Razorpay retries a
    // failed delivery, and a capture that timed out is worth retrying. Swallow
    // it and the payment is lost with the invoice still unpaid.
    const capturedAmount = isAuthorizedEvent
      ? await this.ensureCaptured(paymentId, 'authorized', authorizedAmount)
      : authorizedAmount;

    let result: {
      alreadyProcessed: boolean;
      invoiceId: string;
      refundAmount: number;
    };
    try {
      result = await this.confirmPayment(
        orderId,
        { razorpayPaymentId: paymentId },
        capturedAmount,
      );
    } catch (error) {
      if (error instanceof NotFoundException) {
        this.logger.error(
          `[razorpay-webhook] no payment record for order ${orderId}`,
        );
        return { received: true };
      }
      throw error;
    }

    if (result.alreadyProcessed) {
      this.logger.log(
        `[razorpay-webhook] payment ${paymentId} already processed — skipping`,
      );
      return { received: true };
    }

    if (result.refundAmount > 0) {
      this.logger.error(
        `[razorpay-webhook] captured payment ${paymentId} for invoice ${result.invoiceId} requires a refund of ${result.refundAmount} paise`,
      );
      return { received: true };
    }

    this.logger.log(
      `[razorpay-webhook] payment confirmed: ${paymentId} for invoice ${result.invoiceId}`,
    );

    return { received: true };
  }
}
