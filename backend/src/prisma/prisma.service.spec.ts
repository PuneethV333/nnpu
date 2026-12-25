import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaService } from './prisma.service';
import { LoggerService } from '@/logger/logger.service';
import { metricsRegistry } from '@/observability/metrics.registry';

type QueryHandler = (event: {
  duration: number;
  query: string;
  target: string;
}) => void;

const mockPool = {
  options: { max: 5 },
  totalCount: 2,
  idleCount: 1,
  waitingCount: 0,
  on: jest.fn(),
  connect: jest.fn(),
};
let queryHandlers: QueryHandler[] = [];
const mockOnQuery = (callback: QueryHandler): void => {
  queryHandlers.push(callback);
};
const mockPrismaOptions: unknown[] = [];

jest.mock('@prisma/adapter-pg', () => ({
  PrismaPg: jest.fn(),
}));

jest.mock('pg', () => ({
  Pool: jest.fn(() => mockPool),
}));

jest.mock('@/generated/prisma', () => ({
  PrismaClient: class {
    constructor(options: unknown) {
      mockPrismaOptions.push(options);
    }
    $on(event: string, callback: unknown) {
      if (event === 'query') mockOnQuery(callback as QueryHandler);
      return this;
    }
    $connect = jest.fn();
    $disconnect = jest.fn();
  },
}));

const MockedPrismaPg = PrismaPg as unknown as jest.Mock;
const MockedPool = Pool as unknown as jest.Mock;

describe('PrismaService', () => {
  let logger: LoggerService;
  let logEvent: jest.Mock<unknown, [string, string, Record<string, unknown>]>;

  const configWith = (values: Record<string, unknown>) =>
    ({
      get: jest.fn((key: string) => values[key]),
    }) as unknown as ConfigService;

  beforeEach(() => {
    jest.clearAllMocks();
    metricsRegistry.reset();
    mockPool.options = { max: 5 };
    mockPool.totalCount = 2;
    mockPool.idleCount = 1;
    mockPool.waitingCount = 0;
    mockPool.on.mockClear();
    mockPool.connect = jest.fn().mockResolvedValue({ release: jest.fn() });
    queryHandlers = [];
    logEvent = jest.fn() as jest.Mock<
      unknown,
      [string, string, Record<string, unknown>]
    >;
    logger = {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
      verbose: jest.fn(),
      logEvent,
    };
  });

  it('creates a pg pool with a size of 5 by default', () => {
    new PrismaService(
      configWith({
        DATABASE_URL: 'postgresql://user:pass@pooled.example.com:5432/nnpu',
      }),
      logger,
    );

    expect(MockedPool).toHaveBeenCalledWith({
      connectionString: 'postgresql://user:pass@pooled.example.com:5432/nnpu',
      max: 15,
    });
    expect(MockedPrismaPg).toHaveBeenCalledWith(mockPool, {
      disposeExternalPool: true,
    });
  });

  it('passes DB_POOL_MAX to the pg pool when configured', () => {
    new PrismaService(
      configWith({
        DATABASE_URL: 'postgresql://user:pass@pooled.example.com:5432/nnpu',
        DB_POOL_MAX: '12',
      }),
      logger,
    );

    expect(MockedPool).toHaveBeenCalledWith({
      connectionString: 'postgresql://user:pass@pooled.example.com:5432/nnpu',
      max: 12,
    });
  });

  it('subscribes to Prisma query events and logs slow queries without params', () => {
    new PrismaService(
      configWith({
        DATABASE_URL: 'postgresql://user:pass@pooled.example.com:5432/nnpu',
        SLOW_QUERY_MS: '200',
      }),
      logger,
    );

    expect(queryHandlers).toHaveLength(1);
    const handler = queryHandlers[0];

    handler({ duration: 25, query: 'SELECT 1', target: 'ClientEngine' });
    expect(logEvent.mock.calls).toHaveLength(0);

    const longQuery = `SELECT ${'x'.repeat(600)}`;
    handler({ duration: 250, query: longQuery, target: 'ClientEngine' });

    expect(logEvent).toHaveBeenCalledWith('warn', 'Slow database query', {
      durationMs: 250,
      target: 'ClientEngine',
      query: expect.stringMatching(/^SELECT /) as string,
    });
    const fields = logEvent.mock.calls[0][2] as { query: string };
    expect(fields.query.length).toBeLessThanOrEqual(501);
    expect(fields.query).not.toContain('params');
  });

  it('records query counts, durations and pool checkouts in metrics', async () => {
    new PrismaService(
      configWith({
        DATABASE_URL: 'postgresql://user:pass@pooled.example.com:5432/nnpu',
      }),
      logger,
    );

    const handler = queryHandlers[0];
    handler({ duration: 40, query: 'SELECT 1', target: 'ClientEngine' });
    handler({ duration: 300, query: 'SELECT 2', target: 'ClientEngine' });

    await mockPool.connect();

    const snapshot = metricsRegistry.snapshot();
    expect(snapshot.db).toEqual({
      queries: 2,
      queryDurationMs: 340,
      slowQueries: 1,
    });
    expect(snapshot.pool.acquireCount).toBe(1);
    expect(snapshot.pool.waitDurationMs).toBeGreaterThanOrEqual(0);
    expect(snapshot.pool.live).toEqual({
      max: 5,
      totalCount: 2,
      idleCount: 1,
      waitingCount: 0,
    });
  });
});
