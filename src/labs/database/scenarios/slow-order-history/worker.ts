import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { serveJobs } from '../../../../platform/worker/serve';
import { measure, type MeasureJob, type MeasureOutcome } from './measure';

void serveJobs<MeasureJob, MeasureOutcome>(async () => {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  return (job) => measure(SQL, job);
});
