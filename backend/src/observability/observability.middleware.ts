import type { NextFunction, Request, Response } from 'express';
import { performance } from 'node:perf_hooks';
import { LoggerService } from '@/logger/logger.service';
import { metricsRegistry } from './metrics.registry';
import {
  createRequestMetricsState,
  runWithRequestMetrics,
} from './request-metrics';

const INFRA_PATHS = new Set([
  '/',
  '/health',
  '/metrics',
  '/v1/health',
  '/v1/metrics',
]);

export interface ObservabilityMiddlewareOptions {
  logger: LoggerService;
  slowRequestMs: number;
}

/**
 * Per-request query/DB metrics via AsyncLocalStorage plus slow-request logs.
 *
 * Registered in `main.ts` with `app.use(...)` so it runs before guards and
 * interceptors. That ordering matters: `JwtAuthGuard` performs the identity
 * query, and an interceptor-based timer would miss it.
 *
 * Every request is counted; normal requests only log at debug level (off in
 * production, where Cloud Run already records access logs), while requests
 * slower than `SLOW_REQUEST_MS` emit a structured warning.
 */
export const createObservabilityMiddleware = ({
  logger,
  slowRequestMs,
}: ObservabilityMiddlewareOptions) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const state = createRequestMetricsState();
    const startedAt = performance.now();
    const method = req.method;
    const path = req.path || req.url.split('?')[0];
    const isInfra = INFRA_PATHS.has(path);

    metricsRegistry.recordRequestStart();

    let finished = false;
    const finish = (): void => {
      if (finished) return;
      finished = true;

      const durationMs = performance.now() - startedAt;
      const isSlow = durationMs >= slowRequestMs;
      const statusCode = res.statusCode;
      metricsRegistry.recordRequestEnd(statusCode, isSlow);

      const fields = {
        method,
        path,
        statusCode,
        durationMs: Math.round(durationMs * 10) / 10,
        queryCount: state.queryCount,
        queryDurationMs: Math.round(state.queryDurationMs * 10) / 10,
        slowQueryCount: state.slowQueryCount,
        poolWaitCount: state.poolWaitCount,
        poolWaitMs: Math.round(state.poolWaitMs * 10) / 10,
      };

      if (isSlow) {
        logger.logEvent('warn', 'Slow request', fields);
      } else if (!isInfra) {
        logger.logEvent('debug', 'Request completed', fields);
      }
    };

    res.once('finish', finish);
    res.once('close', finish);

    runWithRequestMetrics(state, () => next());
  };
};
