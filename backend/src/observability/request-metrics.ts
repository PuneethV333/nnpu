import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestMetricsState {
  queryCount: number;
  queryDurationMs: number;
  slowQueryCount: number;
  poolWaitCount: number;
  poolWaitMs: number;
}

const storage = new AsyncLocalStorage<RequestMetricsState>();

export const createRequestMetricsState = (): RequestMetricsState => ({
  queryCount: 0,
  queryDurationMs: 0,
  slowQueryCount: 0,
  poolWaitCount: 0,
  poolWaitMs: 0,
});

export const runWithRequestMetrics = <T>(
  state: RequestMetricsState,
  callback: () => T,
): T => storage.run(state, callback);

export const getRequestMetrics = (): RequestMetricsState | undefined =>
  storage.getStore();

/** Records one physical SQL query executed inside the current request. */
export const recordQueryForRequest = (
  durationMs: number,
  isSlow: boolean,
): void => {
  const state = storage.getStore();
  if (!state) return;
  state.queryCount += 1;
  state.queryDurationMs += durationMs;
  if (isSlow) state.slowQueryCount += 1;
};

/** Records one connection-pool checkout wait inside the current request. */
export const recordPoolWaitForRequest = (waitMs: number): void => {
  const state = storage.getStore();
  if (!state) return;
  state.poolWaitCount += 1;
  state.poolWaitMs += waitMs;
};
