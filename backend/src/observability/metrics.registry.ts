export interface PoolStats {
  max: number;
  totalCount: number;
  idleCount: number;
  waitingCount: number;
}

export interface MetricsSnapshot {
  startedAt: string;
  uptimeSeconds: number;
  requests: {
    total: number;
    inFlight: number;
    slow: number;
    errors: number;
  };
  db: {
    queries: number;
    queryDurationMs: number;
    slowQueries: number;
  };
  pool: {
    acquireCount: number;
    waitDurationMs: number;
    maxWaitMs: number;
    live: PoolStats | null;
  };
}

type PoolStatsProvider = () => PoolStats | null;

const roundMs = (value: number): number => Math.round(value * 10) / 10;

/**
 * Process-local counters, exposed on `GET /v1/metrics` and written to the
 * structured logs. They are deliberately in-memory: a scrape returns numbers
 * for the instance that served it, which is enough to spot query fan-out,
 * pool queueing and slow requests from Cloud Run's per-instance logs. No
 * external metrics SDK is introduced on the low-RAM host.
 */
export class MetricsRegistry {
  private startedAt = Date.now();
  private requestTotal = 0;
  private requestInFlight = 0;
  private slowRequests = 0;
  private errorRequests = 0;
  private queryCount = 0;
  private queryDurationMs = 0;
  private slowQueryCount = 0;
  private poolAcquireCount = 0;
  private poolWaitDurationMs = 0;
  private poolMaxWaitMs = 0;
  private poolStatsProvider: PoolStatsProvider | undefined;

  registerPoolStatsProvider(provider: PoolStatsProvider): void {
    this.poolStatsProvider = provider;
  }

  recordRequestStart(): void {
    this.requestTotal += 1;
    this.requestInFlight += 1;
  }

  recordRequestEnd(statusCode: number, isSlow: boolean): void {
    this.requestInFlight = Math.max(0, this.requestInFlight - 1);
    if (isSlow) this.slowRequests += 1;
    if (statusCode >= 500) this.errorRequests += 1;
  }

  recordQuery(durationMs: number, isSlow: boolean): void {
    this.queryCount += 1;
    this.queryDurationMs += durationMs;
    if (isSlow) this.slowQueryCount += 1;
  }

  recordPoolWait(waitMs: number): void {
    this.poolAcquireCount += 1;
    this.poolWaitDurationMs += waitMs;
    if (waitMs > this.poolMaxWaitMs) this.poolMaxWaitMs = waitMs;
  }

  snapshot(): MetricsSnapshot {
    let live: PoolStats | null = null;
    try {
      live = this.poolStatsProvider?.() ?? null;
    } catch {
      live = null;
    }

    return {
      startedAt: new Date(this.startedAt).toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      requests: {
        total: this.requestTotal,
        inFlight: this.requestInFlight,
        slow: this.slowRequests,
        errors: this.errorRequests,
      },
      db: {
        queries: this.queryCount,
        queryDurationMs: roundMs(this.queryDurationMs),
        slowQueries: this.slowQueryCount,
      },
      pool: {
        acquireCount: this.poolAcquireCount,
        waitDurationMs: roundMs(this.poolWaitDurationMs),
        maxWaitMs: roundMs(this.poolMaxWaitMs),
        live,
      },
    };
  }

  reset(): void {
    this.startedAt = Date.now();
    this.requestTotal = 0;
    this.requestInFlight = 0;
    this.slowRequests = 0;
    this.errorRequests = 0;
    this.queryCount = 0;
    this.queryDurationMs = 0;
    this.slowQueryCount = 0;
    this.poolAcquireCount = 0;
    this.poolWaitDurationMs = 0;
    this.poolMaxWaitMs = 0;
  }
}

export const metricsRegistry = new MetricsRegistry();
