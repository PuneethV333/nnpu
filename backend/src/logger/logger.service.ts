import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';
import pino from 'pino';

/**
 * Resolved lazily, on first use, rather than at module load.
 *
 * `const isDev = process.env.NODE_ENV !== 'production'` used to run when this
 * file was first imported — which happens while Nest is still building the
 * module graph, *before* ConfigModule has read `.env`. Any NODE_ENV that lived
 * only in `.env` was therefore invisible here, so a production deploy without
 * NODE_ENV in the real process environment got `isDev === true`: debug-level
 * logging and the pino-pretty transport in production, which is both noisy and
 * a formatting tax on every line.
 */
let logger: pino.Logger | undefined;

// Cloud Logging reads `severity`, not pino's numeric `level`. Its accepted
// values differ from pino's labels (`warn` → `WARNING`, `trace` → `DEBUG`),
// and an unrecognised value is silently treated as DEFAULT, hiding errors.
const toCloudSeverity = (label: string): string => {
  switch (label) {
    case 'trace':
    case 'debug':
      return 'DEBUG';
    case 'info':
      return 'INFO';
    case 'warn':
      return 'WARNING';
    case 'error':
      return 'ERROR';
    case 'fatal':
      return 'CRITICAL';
    default:
      return label.toUpperCase();
  }
};

const getLogger = (): pino.Logger => {
  if (logger) return logger;

  const isDev = process.env['NODE_ENV'] !== 'production';

  logger = pino({
    level: isDev ? 'debug' : 'info',
    formatters: {
      level: (label) => ({ severity: toCloudSeverity(label) }),
    },
    transport: isDev
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            levelFirst: true,
            translateTime: 'HH:MM:ss',
            ignore: 'pid,hostname',
            singleLine: true,
          },
        }
      : undefined, // structured JSON in production, no transport overhead
  });

  return logger;
};

@Injectable()
export class LoggerService implements NestLoggerService {
  log(message: string, context?: string) {
    getLogger().info({ context }, message);
  }

  error(message: string, trace?: string, context?: string) {
    getLogger().error({ context, trace }, message);
  }

  warn(message: string, context?: string) {
    getLogger().warn({ context }, message);
  }

  debug(message: string, context?: string) {
    getLogger().debug({ context }, message);
  }

  verbose(message: string, context?: string) {
    getLogger().trace({ context }, message);
  }

  /**
   * Structured log with extra fields (slow requests, slow SQL, pool waits).
   * Kept separate from `log()` so pino emits real JSON fields that Cloud
   * Logging can filter on rather than a pre-stringified blob.
   */
  logEvent(
    level: 'debug' | 'info' | 'warn' | 'error',
    message: string,
    fields: Record<string, unknown>,
  ): void {
    const log = getLogger();
    switch (level) {
      case 'debug':
        log.debug(fields, message);
        break;
      case 'info':
        log.info(fields, message);
        break;
      case 'warn':
        log.warn(fields, message);
        break;
      case 'error':
        log.error(fields, message);
        break;
    }
  }
}
