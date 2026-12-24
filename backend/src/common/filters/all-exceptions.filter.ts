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
import {
  sanitizeHeaders,
  sanitizeValue,
} from '@/common/utils/sentry-sanitize.util';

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
          // `request.url` includes the query string in Express; use the path
          // alone so a secret in `?token=…` cannot leak into tags.
          route: request.path || request.url.split('?')[0],
          method: request.method,
        },
        extra: {
          ip: request.ip,
          headers: sanitizeHeaders(
            (request.headers as Record<string, string> | undefined) ?? {},
          ),
          query: sanitizeValue(request.query),
          params: sanitizeValue(request.params),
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
}
