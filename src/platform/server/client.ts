import { createWorkerClient, RunError } from '../worker/client';
import type { ServerAnswer, ServerJob, ServerOutcome } from './run';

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

/** Runs the learner's code with the visible data and with the second data set. Code that cannot start is an error for the learner. */
export async function runBoth(run: typeof runServers, visible: ServerJob, second: ServerJob): Promise<{ answers: ServerAnswer[]; second: ServerOutcome }> {
  const [first, other] = await run([visible, second]);
  if (!first!.ok) throw new RunError(first!.error);
  return { answers: first!.answers, second: other! };
}
