import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { performance } from 'node:perf_hooks';
import { PrismaClient, type Prisma } from '@/generated/prisma';
import { LoggerService } from '@/logger/logger.service';
import { metricsRegistry } from '@/observability/metrics.registry';
import {
  recordPoolWaitForRequest,
  recordQueryForRequest,
} from '@/observability/request-metrics';

type PrismaLogOptions = Prisma.PrismaClientOptions & {
  log: [{ emit: 'event'; level: 'query' }];
};

const MAX_LOGGED_QUERY_LENGTH = 500;

const truncateQuery = (sql: string): string =>
  sql.length > MAX_LOGGED_QUERY_LENGTH
    ? `${sql.slice(0, MAX_LOGGED_QUERY_LENGTH)}…`
    : sql;

/**
 * Wraps `pool.connect` so both callback-based checkouts (`pool.query` uses one
 * internally) and promise-based interactive transactions are timed. The wait
 * ends when a client is actually handed out, so it includes queueing behind a
 * saturated `DB_POOL_MAX`, which is the number that explains latency spikes.
 */
const instrumentPool = (
  pool: Pool,
  options: { slowQueryMs: number; logger: LoggerService },
): void => {
  const { slowQueryMs, logger } = options;
  const originalConnect = pool.connect.bind(pool) as (
    ...args: unknown[]
  ) => unknown;

  const finishWait = (startedAt: number, failed: boolean): void => {
    const waitMs = performance.now() - startedAt;
    metricsRegistry.recordPoolWait(waitMs);
    recordPoolWaitForRequest(waitMs);
    if (waitMs >= slowQueryMs) {
      logger.logEvent('warn', 'Slow database pool wait', {
        waitMs: Math.round(waitMs * 10) / 10,
        max: pool.options.max ?? null,
        totalCount: pool.totalCount,
        idleCount: pool.idleCount,
        waitingCount: pool.waitingCount,
        failed,
      });
    }
  };

  pool.connect = ((...args: unknown[]) => {
    const startedAt = performance.now();
    const callback = args.find(
      (arg): arg is (...cbArgs: unknown[]) => void => typeof arg === 'function',
    );

    if (callback) {
      return originalConnect(
        (err: Error | undefined, client: unknown, release: unknown): void => {
          finishWait(startedAt, Boolean(err));
          callback(err, client, release);
        },
      );
    }

    const result = originalConnect();
    if (!result || typeof (result as Promise<unknown>).then !== 'function') {
      return result;
    }
    return (result as Promise<unknown>).then(
      (client) => {
        finishWait(startedAt, false);
        return client;
      },
      (err: unknown) => {
        finishWait(startedAt, true);
        throw err;
      },
    );
  }) as Pool['connect'];

  pool.on('error', (err: Error) => {
    logger.logEvent('error', 'Database pool error', {
      error: err.message,
      max: pool.options.max ?? null,
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
    });
  });
};

@Injectable()
export class PrismaService
  extends PrismaClient<PrismaLogOptions>
  implements OnModuleInit, OnModuleDestroy
{
  private readonly pool: Pool;
  private readonly slowQueryMs: number;

  constructor(config: ConfigService, logger: LoggerService) {
    const configuredPoolMax = Number(config.get('DB_POOL_MAX') ?? 15);
    const poolMax =
      Number.isInteger(configuredPoolMax) && configuredPoolMax > 0
        ? configuredPoolMax
        : 5;
    const configuredSlowQueryMs = Number(config.get('SLOW_QUERY_MS') ?? 200);
    const slowQueryMs =
      Number.isFinite(configuredSlowQueryMs) && configuredSlowQueryMs > 0
        ? configuredSlowQueryMs
        : 200;

    // An explicit pg.Pool (instead of handing the config object to PrismaPg)
    // lets us time connection checkout waits and expose live pool occupancy.
    const pool = new Pool({
      connectionString: config.get<string>('DATABASE_URL'),
      max: poolMax,
    });
    instrumentPool(pool, { slowQueryMs, logger });

    const adapter = new PrismaPg(pool, { disposeExternalPool: true });

    // `log: [{ emit: 'event', level: 'query' }]` is what makes `$on('query')`
    // fire. It does not print queries by itself; the handler below records
    // per-request counts/durations and warns only above SLOW_QUERY_MS.
    super({ adapter, log: [{ emit: 'event', level: 'query' }] });

    this.pool = pool;
    this.slowQueryMs = slowQueryMs;

    metricsRegistry.registerPoolStatsProvider(() => ({
      max: this.pool.options.max ?? poolMax,
      totalCount: this.pool.totalCount,
      idleCount: this.pool.idleCount,
      waitingCount: this.pool.waitingCount,
    }));

    this.$on('query', (event: Prisma.QueryEvent) => {
      const isSlow = event.duration >= this.slowQueryMs;
      metricsRegistry.recordQuery(event.duration, isSlow);
      recordQueryForRequest(event.duration, isSlow);

      if (isSlow) {
        logger.logEvent('warn', 'Slow database query', {
          durationMs: Math.round(event.duration * 10) / 10,
          target: event.target,
          query: truncateQuery(event.query),
        });
      }
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
