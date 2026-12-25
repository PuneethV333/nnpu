import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import {
  REDIS_CLIENT_ANNOUNCEMENT,
  REDIS_CLIENT_ATTENDANCE,
  REDIS_CLIENT_AUTH,
  REDIS_CLIENT_CALENDAR,
  REDIS_CLIENT_PROFILE,
  REDIS_CLIENT_SECTIONS,
  REDIS_CLIENT_TIMETABLE,
} from './redis.constants';
import { Redis } from 'ioredis';
import { LoggerService } from '@/logger/logger.service';

@Injectable()
export class RedisService implements OnModuleDestroy {
  /** Connection label used in log lines; subclasses override it. */
  protected readonly label: string = 'default';

  constructor(
    protected readonly redis: Redis,
    protected readonly logger: LoggerService,
  ) {
    this.redis.on('error', (err) =>
      this.logger.error(`[redis:${this.label}] ${err.message}`),
    );
    this.redis.on('connect', () =>
      this.logger.log(`[redis:${this.label}] connected`),
    );
  }
  /**
   * Runs a cache operation, swallowing a Redis outage.
   *
   * Every method below is a *cache* operation: a miss and an unreachable cache
   * are the same thing to a caller that can recompute from Postgres. Failing hard
   * turned a cache outage into a wave of 500s across every screen that reads
   * through the cache, which is the opposite of what a cache is for.
   *
   * `getStrict` is the deliberate exception — see its note.
   */
  private async safe<T>(
    op: string,
    fn: () => Promise<T>,
    fallback: T,
  ): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      this.logger.warn(
        `[redis] ${op} failed, continuing without cache: ${(err as Error).message}`,
      );
      return fallback;
    }
  }

  /**
   * Cache read that yields `null` when Redis is unreachable.
   *
   * Note this makes "outage" indistinguishable from "miss" for cache callers,
   * which is correct for them but NOT for token revocation: `JwtAuthGuard` must
   * be able to tell the two apart, so it uses `getStrict`.
   */
  async get<T>(key: string): Promise<T | null> {
    return this.safe(
      'get',
      async () => {
        const val = await this.redis.get(key);
        if (!val) return null;
        try {
          return JSON.parse(val) as T;
        } catch {
          return null;
        }
      },
      null,
    );
  }

  /**
   * Cache read that propagates a Redis outage.
   *
   * Exists solely for `JwtAuthGuard.assertNotRevoked`. Treating an outage as
   * "not blacklisted" would fail open and honour revoked tokens; failing closed
   * with a 401 would log out the entire school on a cache blip. The guard needs
   * the error to answer 503 and let the client retry.
   */
  async getStrict<T>(key: string): Promise<T | null> {
    const val = await this.redis.get(key);
    if (!val) return null;
    try {
      return JSON.parse(val) as T;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T, ttl: number = 3600) {
    await this.safe(
      'set',
      async () => {
        await this.redis.set(key, JSON.stringify(value), 'EX', ttl);
        return undefined;
      },
      undefined,
    );
  }

  /**
   * Atomic increment, used for attempt counters where a read-then-write would
   * lose counts under concurrency.
   *
   * Returns -1 when the key does not exist, matching ioredis, so callers can
   * apply a TTL only on first use.
   */
  async incr(key: string): Promise<number> {
    // 0 on outage. Only the login lockout uses this, and it already fails open
    // around these calls — an unreachable cache must not lock everyone out or
    // prevent them logging in.
    return this.safe('incr', () => this.redis.incr(key), 0);
  }

  /** Sets a TTL on a key that has no expiry yet. */
  async expire(key: string, ttl: number): Promise<void> {
    await this.safe(
      'expire',
      async () => {
        await this.redis.expire(key, ttl);
      },
      undefined,
    );
  }

  async del(key: string): Promise<boolean> {
    // false on outage: a stale entry self-heals on the next write or TTL expiry,
    // which is preferable to failing the request that triggered the delete.
    return this.safe('del', async () => (await this.redis.del(key)) > 0, false);
  }

  /**
   * Deletes many exact keys in one round trip.
   *
   * For bulk invalidation where the caller already knows the full key set.
   * Looping `del` would work but costs a round trip per key, and looping
   * `delPattern` is far worse — that runs a SCAN over the whole keyspace each
   * time, so invalidating 125 profiles that way scans the keyspace 125 times.
   * DEL with many keys is O(N) total and one round trip.
   *
   * Chunked so a very large set cannot produce a single oversized command.
   */
  async delMany(keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;

    let deleted = 0;
    const CHUNK = 500;

    for (let i = 0; i < keys.length; i += CHUNK) {
      const chunk = keys.slice(i, i + CHUNK);
      deleted += await this.safe(
        'delMany',
        async () => this.redis.del(...chunk),
        0,
      );
    }

    return deleted;
  }

  async delPattern(pattern: string): Promise<number> {
    return this.safe('delPattern', () => this.scanAndDelete(pattern), 0);
  }

  private async scanAndDelete(pattern: string): Promise<number> {
    let cursor = '0';
    let deleteCount = 0;

    do {
      const [nextCursor, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        100,
      );
      cursor = nextCursor;

      if (keys.length > 0) {
        // Count what DEL actually removed rather than how many keys SCAN
        // returned. SCAN may return the same key twice (that is allowed when
        // the keyspace is rehashed mid-iteration), and a key can expire or be
        // deleted between the SCAN and the DEL. Both made the returned count
        // larger than the number of keys really gone, which is what this
        // method reports as its result.
        deleteCount += await this.redis.del(...keys);
      }
    } while (cursor !== '0');

    return deleteCount;
  }

  async onModuleDestroy() {
    await this.redis.quit();
  }
}

/**
 * Module-scoped Redis handles.
 *
 * Each domain gets its own ioredis connection (and its own connection pool
 * entry) so one noisy keyspace or blocking command cannot starve another
 * module's cache. The physical database/URL comes from env
 * `REDIS_<MODULE>_URL` / `REDIS_<MODULE>_DB`, falling back to `REDIS_URL`
 * with the provider's default database. The classes all share the same
 * fail-soft API via `RedisService`.
 */
@Injectable()
export class AuthRedisService extends RedisService {
  protected override readonly label = 'auth';

  constructor(@Inject(REDIS_CLIENT_AUTH) redis: Redis, logger: LoggerService) {
    super(redis, logger);
  }
}

@Injectable()
export class ProfileRedisService extends RedisService {
  protected override readonly label = 'profile';

  constructor(
    @Inject(REDIS_CLIENT_PROFILE) redis: Redis,
    logger: LoggerService,
  ) {
    super(redis, logger);
  }
}

@Injectable()
export class TimetableRedisService extends RedisService {
  protected override readonly label = 'timetable';

  constructor(
    @Inject(REDIS_CLIENT_TIMETABLE) redis: Redis,
    logger: LoggerService,
  ) {
    super(redis, logger);
  }
}

@Injectable()
export class AttendanceRedisService extends RedisService {
  protected override readonly label = 'attendance';

  constructor(
    @Inject(REDIS_CLIENT_ATTENDANCE) redis: Redis,
    logger: LoggerService,
  ) {
    super(redis, logger);
  }
}

@Injectable()
export class CalendarRedisService extends RedisService {
  protected override readonly label = 'calendar';

  constructor(
    @Inject(REDIS_CLIENT_CALENDAR) redis: Redis,
    logger: LoggerService,
  ) {
    super(redis, logger);
  }
}

@Injectable()
export class AnnouncementRedisService extends RedisService {
  protected override readonly label = 'announcement';

  constructor(
    @Inject(REDIS_CLIENT_ANNOUNCEMENT) redis: Redis,
    logger: LoggerService,
  ) {
    super(redis, logger);
  }
}

@Injectable()
export class SectionsRedisService extends RedisService {
  protected override readonly label = 'sections';

  constructor(
    @Inject(REDIS_CLIENT_SECTIONS) redis: Redis,
    logger: LoggerService,
  ) {
    super(redis, logger);
  }
}
