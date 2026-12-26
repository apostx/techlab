import type { WorkerRequest, WorkerResponse } from './messages';

/** Worker side: loads an engine once, then answers requests from createWorkerClient. */
export async function serveJobs<Job, Outcome>(load: () => Promise<(job: Job) => Outcome | Promise<Outcome>>) {
  const send = (message: WorkerResponse<Outcome>) => self.postMessage(message);
  try {
    const run = await load();
    self.onmessage = async ({ data }: MessageEvent<WorkerRequest<Job>>) => {
      const outcomes: Outcome[] = [];
      for (const job of data.jobs) outcomes.push(await run(job));
      send({ type: 'done', id: data.id, outcomes });
    };
    send({ type: 'ready' });
  } catch {
    send({ type: 'failed' });
  }
}
