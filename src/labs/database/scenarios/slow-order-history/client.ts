import { createWorkerClient } from '../../../../platform/worker/client';
import type { MeasureJob, MeasureOutcome } from './measure';

export const runMeasurements = createWorkerClient<MeasureJob, MeasureOutcome>({
  create: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  timeLimitMs: 6000,
  loadMessage: 'SQLite could not be loaded. Check your connection, then run the queries again.',
  timeoutMessage: 'The script was stopped after 6 seconds. Check it for a recursion that never ends.',
});
