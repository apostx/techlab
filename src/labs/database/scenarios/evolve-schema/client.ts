import { createWorkerClient } from '../../../../platform/worker/client';
import type { MigrationJob, MigrationOutcome } from './migrate';

export const runMigration = createWorkerClient<MigrationJob, MigrationOutcome>({
  create: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  timeLimitMs: 6000,
  loadMessage: 'SQLite could not be loaded. Check your connection, then run the release again.',
  timeoutMessage: 'The script was stopped after 6 seconds. Check it for a recursion that never ends.',
});
