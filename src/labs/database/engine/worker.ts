import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { runJob, type SqlJob, type SqlOutcome } from './run';

export interface WorkerRequest {
  id: number;
  jobs: SqlJob[];
}

export type WorkerResponse = { type: 'ready' } | { type: 'failed' } | { type: 'done'; id: number; outcomes: SqlOutcome[] };

const send = (message: WorkerResponse) => self.postMessage(message);

try {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
    send({ type: 'done', id: data.id, outcomes: data.jobs.map((job) => runJob(SQL, job)) });
  };
  send({ type: 'ready' });
} catch {
  send({ type: 'failed' });
}
