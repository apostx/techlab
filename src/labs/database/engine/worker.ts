import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { serveJobs } from '../../../platform/worker/serve';
import { runJob, type SqlJob, type SqlOutcome } from './run';

void serveJobs<SqlJob, SqlOutcome>(async () => {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  return (job) => runJob(SQL, job);
});
