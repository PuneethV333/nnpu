import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Sentry from '@sentry/node';
import { LoggerService } from '@/logger/logger.service';

/**
 * Keys that must never leave the server as part of a Sentry event.
 * Matched case-insensitively against request header and body keys.
 */
const SANITIZED_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'password',
  'oldpassword',
  'newpassword',
  'refreshtoken',
  'accesstoken',
  'token',
  'secret',
  'authtoken',
]);

/**
 * Wraps the Sentry Node SDK so the backend can capture errors and performance
 * data without coupling the rest of the codebase to `@sentry/node`.
 *
 * Initialization is soft-fail: when `SENTRY_DSN` is absent (local dev,
 * test), the SDK is simply not initialised and a message is logged. Nothing
 * crashes.
 *
 * PII is never sent: request `Authorization`/`Cookie` headers and password /
 * token body fields are stripped in `beforeSend`, and no Sentry user context
 * is set from auth data here.
 */
@Injectable()
export class SentryService {
  private initialized = false;

  constructor(
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Call once, as early as possible (see `main.ts`). Idempotent — subsequent
   * calls are no-ops.
   */
  init(): void {
    if (this.initialized) {
      return;
    }
    this.initialized = true;

    const dsn = this.config.get<string>('SENTRY_DSN');
    if (!dsn) {
      this.logger.log(
        'SENTRY_DSN not configured — Sentry error capture disabled.',
        'SentryService',
      );
      return;
    }

    const environment = (
      this.config.get<string>('NODE_ENV') ?? 'development'
    ).toLowerCase();
    const release = this.config.get<string>('SENTRY_RELEASE');

    Sentry.init({
      dsn,
      environment,
      ...(release ? { release } : {}),
      tracesSampleRate: this.sampleRate(
        'SENTRY_TRACES_SAMPLE_RATE',
        environment,
      ),
      profilesSampleRate: this.sampleRate(
        'SENTRY_PROFILES_SAMPLE_RATE',
        environment,
      ),
      integrations: [
        Sentry.httpIntegration(),
        Sentry.onUncaughtExceptionIntegration(),
        Sentry.onUnhandledRejectionIntegration(),
      ],
      beforeSend: (event: Sentry.Event): Sentry.Event | null =>
        this.beforeSend(event),
      beforeSendTransaction: (event: Sentry.Event): Sentry.Event | null =>
        this.beforeSendTransaction(event),
    } as unknown as Parameters<typeof Sentry.init>[0]);

    this.logger.log(
      `Sentry initialised (environment=${environment}, release=${release})`,
      'SentryService',
    );
  }

  /**
   * Parses a sample-rate env var into a number in [0, 1]. Defaults to 0.1 in
   * production and 0 everywhere else when unset.
   */
  private sampleRate(key: string, environment: string): number {
    const raw = this.config.get<string>(key);
    if (raw === undefined || raw === '') {
      return environment === 'production' ? 0.1 : 0;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      this.logger.warn(
        `Invalid ${key}=${raw}, falling back to default`,
        'SentryService',
      );
      return environment === 'production' ? 0.1 : 0;
    }
    return Math.min(Math.max(parsed, 0), 1);
  }

  /**
   * Drops every event in the test environment, then strips secrets from the
   * request before it reaches Sentry.
   */
  private beforeSend(event: Sentry.Event): Sentry.Event | null {
    if (this.isTestEnv()) {
      return null;
    }
    return this.sanitizeEvent(event);
  }

  private beforeSendTransaction(event: Sentry.Event): Sentry.Event | null {
    if (this.isTestEnv()) {
      return null;
    }
    return this.sanitizeEvent(event);
  }

  private isTestEnv(): boolean {
    return (this.config.get<string>('NODE_ENV') ?? '').toLowerCase() === 'test';
  }

  private sanitizeEvent(event: Sentry.Event): Sentry.Event {
    if (event.request) {
      event.request.headers = this.sanitizeHeaders(event.request.headers ?? {});
      if (
        event.request.data &&
        typeof event.request.data === 'object' &&
        !Array.isArray(event.request.data)
      ) {
        event.request.data = this.sanitizeObject(
          event.request.data as Record<string, unknown>,
        );
      }
    }
    return event;
  }

  private sanitizeHeaders(
    headers: Record<string, string>,
  ): Record<string, string> {
    const sanitized: Record<string, string> = {};
    for (const [key, value] of Object.entries(headers)) {
      if (SANITIZED_KEYS.has(key.toLowerCase())) {
        sanitized[key] = '[Filtered]';
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized;
  }

  /**
   * Recursively scrubs password/token-like keys from an object so secrets are
   * never transmitted to Sentry.
   */
  private sanitizeObject(
    obj: Record<string, unknown>,
  ): Record<string, unknown> {
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (SANITIZED_KEYS.has(key.toLowerCase())) {
        sanitized[key] = '[Filtered]';
      } else if (value && typeof value === 'object' && !Array.isArray(value)) {
        sanitized[key] = this.sanitizeObject(value as Record<string, unknown>);
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized;
  }

  /**
   * Capture an arbitrary exception in Sentry. Safe to call even when Sentry
   * is not initialised (Sentry.captureException is a no-op without a DSN).
   */
  captureException(exception: unknown, context?: Sentry.CaptureContext): void {
    Sentry.captureException(exception, context);
  }
}
