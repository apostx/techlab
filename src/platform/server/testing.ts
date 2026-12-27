import variant from '@jitl/quickjs-wasmfile-release-sync';
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core';
import initSqlJs from 'sql.js';
import type { CheckResult } from '../types';
import { runServer, type ServerJob, type ServerOutcome } from './run';

const engines = async () => ({ createEngine: () => newQuickJSWASMModuleFromVariant(variant), sqlite: await initSqlJs() });

/** Runs jobs in Node.js, for unit tests. The browser runs them in a worker. */
export async function runJobs(jobs: ServerJob[]): Promise<ServerOutcome[]> {
  const loaded = await engines();
  return Promise.all(jobs.map((job) => runServer(loaded, job)));
}

/** Short view of the checks: the statuses in order, and the feedback by id. */
export const summarize = (checks: CheckResult[]) => ({
  statuses: checks.map((check) => check.status),
  detail: (id: string) => checks.find((check) => check.id === id)!.detail,
});
