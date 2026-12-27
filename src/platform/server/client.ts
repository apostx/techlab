import { createWorkerClient } from '../worker/client';
import type { ServerJob, ServerOutcome } from './run';

const createClient = (create: () => Worker) =>
  createWorkerClient<ServerJob, ServerOutcome>({
    create,
    // Each server has its own, shorter limit. This one only acts when that limit fails.
    timeLimitMs: 6000,
    loadMessage: 'The server model could not be loaded. Check your connection, then run the requests again.',
    timeoutMessage: 'The server was stopped because it needed too long. Check your code for a loop that never ends.',
  });

export const runServers = createClient(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));

/** For jobs with a database. */
export const runServersWithSqlite = createClient(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'sqlite' }));
