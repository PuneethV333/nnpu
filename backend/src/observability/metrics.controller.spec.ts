import { MetricsController } from './metrics.controller';
import { metricsRegistry } from './metrics.registry';

describe('MetricsController', () => {
  beforeEach(() => {
    metricsRegistry.reset();
  });

  it('returns aggregate request, query and pool counters', () => {
    metricsRegistry.recordRequestStart();
    metricsRegistry.recordRequestEnd(200, true);
    metricsRegistry.recordQuery(250, true);
    metricsRegistry.recordPoolWait(12);
    metricsRegistry.registerPoolStatsProvider(() => ({
      max: 15,
      totalCount: 4,
      idleCount: 2,
      waitingCount: 1,
    }));

    const snapshot = new MetricsController().getMetrics();

    expect(snapshot.requests).toEqual({
      total: 1,
      inFlight: 0,
      slow: 1,
      errors: 0,
    });
    expect(snapshot.db).toEqual({
      queries: 1,
      queryDurationMs: 250,
      slowQueries: 1,
    });
    expect(snapshot.pool).toEqual({
      acquireCount: 1,
      waitDurationMs: 12,
      maxWaitMs: 12,
      live: { max: 15, totalCount: 4, idleCount: 2, waitingCount: 1 },
    });
    expect(snapshot.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('does not fail if a pool stats provider throws', () => {
    metricsRegistry.registerPoolStatsProvider(() => {
      throw new Error('pool closed');
    });

    expect(() => new MetricsController().getMetrics()).not.toThrow();
    expect(new MetricsController().getMetrics().pool.live).toBeNull();
  });
});
