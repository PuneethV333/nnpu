import {
  FailOpenRedisThrottlerStorage,
  createRedisThrottlerStorage,
} from './fail-open-redis-throttler.storage';
import type { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import type { LoggerService } from '@/logger/logger.service';

describe('FailOpenRedisThrottlerStorage', () => {
  let inner: { increment: jest.Mock; onModuleDestroy: jest.Mock };
  let logger: { warn: jest.Mock };
  let storage: FailOpenRedisThrottlerStorage;

  beforeEach(() => {
    inner = {
      increment: jest.fn(),
      onModuleDestroy: jest.fn(),
    };
    logger = { warn: jest.fn() };
    storage = new FailOpenRedisThrottlerStorage(
      inner as unknown as ThrottlerStorageRedisService,
      logger as unknown as LoggerService,
    );
  });

  it('returns the Redis result when increment succeeds', async () => {
    const record = {
      totalHits: 2,
      timeToExpire: 60,
      isBlocked: false,
      timeToBlockExpire: 0,
    };
    inner.increment.mockResolvedValue(record);

    await expect(
      storage.increment('key', 60000, 100, 60000, 'default'),
    ).resolves.toBe(record);
    expect(inner.increment).toHaveBeenCalledWith(
      'key',
      60000,
      100,
      60000,
      'default',
    );
  });

  it('fails open and logs when Redis is unreachable', async () => {
    inner.increment.mockRejectedValue(new Error('connect ECONNREFUSED'));

    await expect(
      storage.increment('key', 60000, 100, 60000, 'default'),
    ).resolves.toEqual({
      totalHits: 1,
      timeToExpire: 60,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('failing open'),
    );
  });

  it('closes the underlying Redis connection on shutdown', () => {
    storage.onModuleDestroy();
    expect(inner.onModuleDestroy).toHaveBeenCalledTimes(1);
  });
});

describe('createRedisThrottlerStorage', () => {
  it('returns a fail-open storage instance', () => {
    const logger = { warn: jest.fn() } as unknown as LoggerService;
    const storage = createRedisThrottlerStorage('redis://127.0.0.1:1', logger);

    expect(storage).toBeInstanceOf(FailOpenRedisThrottlerStorage);
    storage.onModuleDestroy();
  });
});
