import { serveJobs } from '../worker/serve';
import { loadQuickJS, loadSqlite } from './load';
import { runServer, type ServerJob, type ServerOutcome } from './run';

void serveJobs<ServerJob, ServerOutcome>(async () => {
  const createEngine = await loadQuickJS();
  // The client names the worker after what it needs, so that only these scenarios load SQLite.
  const sqlite = self.name === 'sqlite' ? await loadSqlite() : undefined;
  return (job) => runServer({ createEngine, sqlite }, job);
});
