/* eslint-disable @typescript-eslint/no-base-to-string */
import { LoggerService } from '@/logger/logger.service';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import Razorpay from 'razorpay';

@Injectable()
export class RazorpayService implements OnModuleInit {
  private razorpay!: Razorpay;
  constructor(
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  onModuleInit() {
    const keyId = this.config.get<string>('RAZORPAY_KEY_ID');
    const keySecret = this.config.get<string>('RAZORPAY_KEY_SECRET');
    this.logger.log(
      `RazorPay initializing with key_id: ${keyId ? 'SET' : 'NOT SET'}, key_secret: ${keySecret ? 'SET' : 'NOT SET'}`,
    );
    try {
      this.razorpay = new Razorpay({
        key_id: keyId,
        key_secret: keySecret,
      });
      this.logger.log('RazorPay initialized successfully');
    } catch (error) {
      this.logger.error(
        'RazorPay initialization failed',
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  async createOrder(amountInPaise: number, receipt: string) {
    this.logger.log(
      `createOrder called with amount: ${amountInPaise}, receipt: ${receipt}`,
    );
    this.logger.log(`Razorpay instance: ${this.razorpay ? 'EXISTS' : 'NULL'}`);
    if (!this.razorpay) {
      this.logger.error('Razorpay instance is null!');
      throw new Error('Razorpay not initialized');
    }
    try {
      const order = await this.razorpay.orders.create({
        amount: amountInPaise,
        currency: 'INR',
        receipt,
      });
      this.logger.log(`Razorpay order created: ${order.id}`);
      return order;
    } catch (error) {
      const errMsg =
        error instanceof Error
          ? error.message
          : typeof error === 'object'
            ? JSON.stringify(error)
            : String(error);
      const errStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(`Razorpay createOrder failed: ${errMsg}`, errStack);
      throw error;
    }
  }

  async fetchPayment(paymentId: string) {
    return this.razorpay.payments.fetch(paymentId);
  }

  /**
   * Capture an authorised payment.
   *
   * `amount` must equal the authorised amount — Razorpay rejects a partial
   * capture here (partial capture needs the `payments/:id/capture` options form,
   * which this flow never wants: the order was minted for the exact balance).
   */
  async capturePayment(paymentId: string, amountInPaise: number) {
    return this.razorpay.payments.capture(paymentId, amountInPaise, 'INR');
  }

  verifyPaymentSignature(
    razorpayOrderId: string,
    razorpayPaymentId: string,
    razorpaySignature: string,
  ): boolean {
    const secret = this.config.get<string>('RAZORPAY_KEY_SECRET');
    if (!secret || !/^[a-f0-9]{64}$/i.test(razorpaySignature)) {
      return false;
    }

    const body = `${razorpayOrderId}|${razorpayPaymentId}`;
    const expectedSignature = createHmac('sha256', secret)
      .update(body)
      .digest();
    const providedSignature = Buffer.from(razorpaySignature, 'hex');

    return (
      expectedSignature.length === providedSignature.length &&
      timingSafeEqual(expectedSignature, providedSignature)
    );
  }
}
