import { loadQuickJS, loadSqlite } from '../../../platform/server/load';
import { serveJobs } from '../../../platform/worker/serve';
import { runConcurrent, type ConcurrentJob, type ConcurrentOutcome } from './concurrent';

void serveJobs<ConcurrentJob, ConcurrentOutcome>(async () => {
  const [createEngine, sqlite] = await Promise.all([loadQuickJS(), loadSqlite()]);
  return (job) => runConcurrent({ createEngine, sqlite }, job);
});
