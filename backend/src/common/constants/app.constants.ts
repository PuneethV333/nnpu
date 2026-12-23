import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Centralized application constants loaded from environment variables.
 * All values have defaults matching the previously hardcoded values.
 */
@Injectable()
export class AppConstants {
  constructor(private readonly config: ConfigService) {}

  /** Default password for newly created accounts (staff and students). */
  get defaultPassword(): string {
    return this.config.get<string>('DEFAULT_PASSWORD') ?? 'nnpu123';
  }

  /**
   * Number of days after a date that attendance can still be edited.
   * 0 = only the same day, 1 = same day + next day, etc.
   */
  get attendanceEditGraceDays(): number {
    return this.config.get<number>('ATTENDANCE_EDIT_GRACE_DAYS') ?? 1;
  }

  /** TTL (ms) for a pending payment without a Razorpay order ID. */
  get unlinkedPendingTtlMs(): number {
    return this.config.get<number>('UNLINKED_PENDING_TTL_MS') ?? 120_000;
  }

  /** TTL (ms) for a pending payment with a Razorpay order ID. */
  get linkedPendingTtlMs(): number {
    return this.config.get<number>('LINKED_PENDING_TTL_MS') ?? 1_800_000;
  }
}
