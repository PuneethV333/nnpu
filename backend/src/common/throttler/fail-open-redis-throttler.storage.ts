import { OnModuleDestroy } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { LoggerService } from '@/logger/logger.service';

interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

/**
 * Redis-backed throttler storage that fails open.
 *
 * The stock Redis storage lets a Redis outage turn every request into a 500.
 * Rate limiting is best-effort here; if Redis is unavailable the request is
 * allowed through and the failure is logged, while Redis itself recovers in
 * the background. The global limits and per-route @Throttle overrides are
 * unchanged.
 */
export class FailOpenRedisThrottlerStorage
  implements ThrottlerStorage, OnModuleDestroy
{
  constructor(
    private readonly inner: ThrottlerStorageRedisService,
    private readonly logger: LoggerService,
  ) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    try {
      return await this.inner.increment(
        key,
        ttl,
        limit,
        blockDuration,
        throttlerName,
      );
    } catch (err) {
      this.logger.warn(
        `[throttler] Redis unavailable, failing open: ${(err as Error).message}`,
      );
      return {
        totalHits: 1,
        timeToExpire: Math.ceil(ttl / 1000),
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    }
  }

  onModuleDestroy() {
    this.inner.onModuleDestroy();
  }
}

export const createRedisThrottlerStorage = (
  redisUrl: string,
  logger: LoggerService,
  db?: number,
): FailOpenRedisThrottlerStorage => {
  const inner = new ThrottlerStorageRedisService(redisUrl, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
    retryStrategy: (times: number) => Math.min(times * 200, 3000),
    ...(typeof db === 'number' && Number.isInteger(db) && db > 0 ? { db } : {}),
  });

  inner.redis.on('error', (err: Error) => {
    logger.warn(`[throttler] Redis connection error: ${err.message}`);
  });

  return new FailOpenRedisThrottlerStorage(inner, logger);
};
