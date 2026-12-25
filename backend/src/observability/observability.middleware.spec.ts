import { EventEmitter } from 'node:events';
import type { NextFunction, Request, Response } from 'express';
import { createObservabilityMiddleware } from './observability.middleware';
import { metricsRegistry } from './metrics.registry';
import {
  recordPoolWaitForRequest,
  recordQueryForRequest,
} from './request-metrics';
import type { LoggerService } from '@/logger/logger.service';

const makeLogger = (): { logger: LoggerService; logEvent: jest.Mock } => {
  const logEvent = jest.fn();
  return {
    logger: { logEvent } as unknown as LoggerService,
    logEvent,
  };
};

const makeResponse = (): Response => {
  const res = new EventEmitter() as EventEmitter & { statusCode: number };
  res.statusCode = 200;
  return res as unknown as Response;
};

describe('createObservabilityMiddleware', () => {
  beforeEach(() => {
    metricsRegistry.reset();
  });

  it('records per-request query, pool and request metrics and logs at debug', () => {
    const { logger, logEvent } = makeLogger();
    const middleware = createObservabilityMiddleware({
      logger,
      slowRequestMs: 1000,
    });
    const req = {
      method: 'GET',
      path: '/v1/users',
      url: '/v1/users',
    } as unknown as Request;
    const res = makeResponse();

    const next: NextFunction = () => {
      recordQueryForRequest(30, false);
      recordPoolWaitForRequest(4);
    };

    middleware(req, res, next);
    res.emit('finish');

    expect(logEvent).toHaveBeenCalledWith(
      'debug',
      'Request completed',
      expect.objectContaining({
        method: 'GET',
        path: '/v1/users',
        statusCode: 200,
        queryCount: 1,
        slowQueryCount: 0,
        poolWaitCount: 1,
      }),
    );
    const snapshot = metricsRegistry.snapshot();
    expect(snapshot.requests.total).toBe(1);
    expect(snapshot.requests.inFlight).toBe(0);
    expect(snapshot.requests.slow).toBe(0);
  });

  it('logs a structured warning for slow requests', () => {
    const { logger, logEvent } = makeLogger();
    const middleware = createObservabilityMiddleware({
      logger,
      slowRequestMs: 0,
    });
    const req = {
      method: 'POST',
      path: '/v1/attendance',
      url: '/v1/attendance',
    } as unknown as Request;
    const res = makeResponse();
    res.statusCode = 500;

    middleware(req, res, () => undefined);
    res.emit('finish');

    expect(logEvent).toHaveBeenCalledWith(
      'warn',
      'Slow request',
      expect.objectContaining({
        method: 'POST',
        path: '/v1/attendance',
        statusCode: 500,
      }),
    );
    const snapshot = metricsRegistry.snapshot();
    expect(snapshot.requests.slow).toBe(1);
    expect(snapshot.requests.errors).toBe(1);
  });

  it('does not log routine health probes at debug', () => {
    const { logger, logEvent } = makeLogger();
    const middleware = createObservabilityMiddleware({
      logger,
      slowRequestMs: 1000,
    });
    const req = {
      method: 'GET',
      path: '/health',
      url: '/health',
    } as unknown as Request;
    const res = makeResponse();

    middleware(req, res, () => undefined);
    res.emit('finish');

    expect(logEvent).not.toHaveBeenCalled();
    expect(metricsRegistry.snapshot().requests.total).toBe(1);
  });

  it('only counts one finish when close also fires', () => {
    const { logger } = makeLogger();
    const middleware = createObservabilityMiddleware({
      logger,
      slowRequestMs: 1000,
    });
    const req = {
      method: 'GET',
      path: '/v1/users',
      url: '/v1/users',
    } as unknown as Request;
    const res = makeResponse();

    middleware(req, res, () => undefined);
    res.emit('finish');
    res.emit('close');

    expect(metricsRegistry.snapshot().requests.total).toBe(1);
    expect(metricsRegistry.snapshot().requests.inFlight).toBe(0);
  });
});
