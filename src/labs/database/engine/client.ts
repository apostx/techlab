import { createWorkerClient } from '../../../platform/worker/client';
import type { ConcurrentJob, ConcurrentOutcome } from './concurrent';
import type { SqlJob, SqlOutcome } from './run';

export const runSql = createWorkerClient<SqlJob, SqlOutcome>({
  create: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  timeLimitMs: 4000,
  loadMessage: 'SQLite could not be loaded. Check your connection, then run the query again.',
  timeoutMessage: 'The query was stopped after 4 seconds. Check it for a join without a condition or a recursion that never ends.',
});

export const runTwoServers = createWorkerClient<ConcurrentJob, ConcurrentOutcome>({
  create: () => new Worker(new URL('./concurrentWorker.ts', import.meta.url), { type: 'module' }),
  // Each job has its own, shorter limit. This one only acts when that limit fails.
  timeLimitMs: 10000,
  loadMessage: 'The server model could not be loaded. Check your connection, then run the orders again.',
  timeoutMessage: 'The servers were stopped because they needed too long. Check your code for a loop that never ends.',
});
