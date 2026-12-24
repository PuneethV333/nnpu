import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import * as Sentry from '@sentry/node';
import { LoggerService } from '@/logger/logger.service';

/**
 * Keys stripped from the request context before it is sent to Sentry.
 * Matched case-insensitively.
 */
const SENTRY_SANITIZED_KEYS = new Set([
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

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: LoggerService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse = isHttpException ? exception.getResponse() : null;

    const message = isHttpException
      ? typeof exceptionResponse === 'string'
        ? exceptionResponse
        : ((exceptionResponse as { message?: string | string[] })?.message ??
          exception.message)
      : 'Internal server error';

    const errorForLog =
      exception instanceof Error ? exception.stack : String(exception);

    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.url} → ${status}`,
        errorForLog,
      );

      // Capture 5xx errors in Sentry with request context (sans secrets).
      Sentry.captureException(exception, {
        tags: {
          statusCode: String(status),
          route: request.url,
          method: request.method,
        },
        extra: {
          ip: request.ip,
          headers: this.sanitizeHeaders(
            (request.headers as Record<string, string> | undefined) ?? {},
          ),
          query: request.query,
          params: request.params,
          // Body is intentionally excluded: it may contain passwords/tokens.
        },
      });
    } else {
      this.logger.warn(`${request.method} ${request.url} → ${status}`);
    }

    response.status(status).json({
      statusCode: status,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }

  private sanitizeHeaders(
    headers: Record<string, string>,
  ): Record<string, string> {
    const sanitized: Record<string, string> = {};
    for (const [key, value] of Object.entries(headers)) {
      if (SENTRY_SANITIZED_KEYS.has(key.toLowerCase())) {
        sanitized[key] = '[Filtered]';
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized;
  }
}
