import type { SqlJob, SqlOutcome } from './run';
import type { WorkerRequest, WorkerResponse } from './worker';

/** Time for one request after SQLite has loaded. A query that needs longer is stopped. */
export const TIME_LIMIT_MS = 4000;

export class SqlRunError extends Error {}

interface Session {
  worker: Worker;
  ready: Promise<void>;
}

let session: Session | undefined;
let nextId = 0;

function openSession(): Session {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const ready = new Promise<void>((resolve, reject) => {
    const fail = () => {
      closeSession();
      reject(new SqlRunError('SQLite could not be loaded. Check your connection, then run the query again.'));
    };
    worker.addEventListener('message', ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.type === 'ready') resolve();
      if (data.type === 'failed') fail();
    });
    worker.addEventListener('error', fail);
  });
  return { worker, ready };
}

function closeSession() {
  session?.worker.terminate();
  session = undefined;
}

/** Runs the jobs in a worker, so a slow query cannot freeze the page. */
export async function runSql(jobs: SqlJob[]): Promise<SqlOutcome[]> {
  session ??= openSession();
  const { worker, ready } = session;
  await ready;
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      worker.removeEventListener('message', receive);
    };
    const receive = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.type !== 'done' || data.id !== id) return;
      finish();
      resolve(data.outcomes);
    };
    const timer = setTimeout(() => {
      finish();
      closeSession();
      reject(new SqlRunError(`The query was stopped after ${TIME_LIMIT_MS / 1000} seconds. Check it for a join without a condition or a recursion that never ends.`));
    }, TIME_LIMIT_MS);
    worker.addEventListener('message', receive);
    worker.postMessage({ id, jobs } satisfies WorkerRequest);
  });
}
