import { createWorkerClient } from '../../../platform/worker/client';
import type { SqlJob, SqlOutcome } from './run';

export const runSql = createWorkerClient<SqlJob, SqlOutcome>({
  create: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  timeLimitMs: 4000,
  loadMessage: 'SQLite could not be loaded. Check your connection, then run the query again.',
  timeoutMessage: 'The query was stopped after 4 seconds. Check it for a join without a condition or a recursion that never ends.',
});
