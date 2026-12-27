import { loadSqlite } from '../../../../platform/server/load';
import { serveJobs } from '../../../../platform/worker/serve';
import { migrate, type MigrationJob, type MigrationOutcome } from './migrate';

void serveJobs<MigrationJob, MigrationOutcome>(async () => {
  const SQL = await loadSqlite();
  return (job) => migrate(SQL, job);
});
