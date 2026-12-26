import type { WorkerRequest, WorkerResponse } from './messages';

/** A problem with running a solution. The message is written for the learner. */
export class RunError extends Error {}

interface Options {
  create: () => Worker;
  /** Time for one request after the engine has loaded. A solution that needs longer is stopped. */
  timeLimitMs: number;
  loadMessage: string;
  timeoutMessage: string;
}

/**
 * Runs learner code in a worker, so a slow solution cannot freeze the page.
 * The worker starts with the first request. It is replaced after a timeout or a failed start.
 */
export function createWorkerClient<Job, Outcome>({ create, timeLimitMs, loadMessage, timeoutMessage }: Options) {
  let session: { worker: Worker; ready: Promise<void> } | undefined;
  let nextId = 0;

  function close(worker: Worker) {
    worker.terminate();
    if (session?.worker === worker) session = undefined;
  }

  function open() {
    const worker = create();
    const ready = new Promise<void>((resolve, reject) => {
      const fail = () => {
        close(worker);
        reject(new RunError(loadMessage));
      };
      worker.addEventListener('message', ({ data }: MessageEvent<WorkerResponse<Outcome>>) => {
        if (data.type === 'ready') resolve();
        if (data.type === 'failed') fail();
      });
      worker.addEventListener('error', fail);
    });
    return { worker, ready };
  }

  return async function run(jobs: Job[]): Promise<Outcome[]> {
    session ??= open();
    const { worker, ready } = session;
    await ready;
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer);
        worker.removeEventListener('message', receive);
      };
      const receive = ({ data }: MessageEvent<WorkerResponse<Outcome>>) => {
        if (data.type !== 'done' || data.id !== id) return;
        finish();
        resolve(data.outcomes);
      };
      const timer = setTimeout(() => {
        finish();
        close(worker);
        reject(new RunError(timeoutMessage));
      }, timeLimitMs);
      worker.addEventListener('message', receive);
      worker.postMessage({ id, jobs } satisfies WorkerRequest<Job>);
    });
  };
}
