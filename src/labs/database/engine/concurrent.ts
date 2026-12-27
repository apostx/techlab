import type { QuickJSContext } from 'quickjs-emscripten-core';
import { callServer, CRASHED, locate, readAnswer, sendRequest, ServerError, startServer } from '../../../platform/server/engine';
import { readState, type Engines, type Row, type ServerAnswer, type ServerRequest } from '../../../platform/server/run';
import type { SqlValues } from '../../../platform/server/sql';
import { Connection, SharedDatabase, WAITS } from './connections';

/**
 * In which order the statements of the two servers run. The numbers are statements of the first and of the second server in turn.
 * After them, the first server runs to its end, and then the second one. [] means one after the other.
 */
export type Schedule = number[];

export interface ConcurrentCase {
  /** SQL that creates the database. */
  database: string;
  /** Each server receives one request at the same time. */
  requests: [ServerRequest, ServerRequest];
  /** With 'all', the case runs with all schedules in which each server is interrupted at most once. */
  schedule: Schedule | 'all';
}

/** Two servers with the same files and one database. Each server has its own connection. */
export interface ConcurrentJob {
  files: Record<string, string>;
  entry: string;
  cases: ConcurrentCase[];
  /** Queries that the page runs at the end of each run, by name. */
  inspect: Record<string, string>;
}

/** Something that one of the servers did, 0 or 1. */
export type TimelineEvent = { server: number } & (
  | { type: 'statement'; sql: string; values: SqlValues; rows: Row[]; changes: number; error: string | null }
  | { type: 'wait'; sql: string; values: SqlValues }
  | { type: 'answer'; status: number | null }
);

export interface ConcurrentRun {
  timeline: TimelineEvent[];
  answers: ServerAnswer[];
  state: Record<string, Row[]>;
}

export type ConcurrentOutcome = { ok: true; cases: ConcurrentRun[][] } | { ok: false; error: string };

export const TIME_LIMIT_MS = 3000;
export const STOPPED = `The servers were stopped after ${TIME_LIMIT_MS / 1000} seconds. Check your code for a loop that never ends.`;
const MAX_STATEMENTS = 100;
const MAX_SCHEDULES = 150;

/** An asynchronous database module. The page decides when each statement runs. */
const ASYNC_DB_JS = `
const send = globalThis.__send;
delete globalThis.__send;

const calls = new Map();
let lastId = 0;

globalThis.__settle = (text) => {
  const { id, error, ...reply } = JSON.parse(text);
  const { resolve, reject, problem } = calls.get(id);
  calls.delete(id);
  if (error === undefined) return resolve(reply);
  problem.message = error;
  reject(problem);
};

function call(sql, params) {
  if (typeof sql !== 'string') throw new TypeError('The SQL statement must be a text');
  const named = params?.length === 1 && typeof params[0] === 'object' && params[0] !== null && !Array.isArray(params[0]);
  const values = named ? params[0] : params?.flat() ?? null;
  // Created here, so that it knows the line of the call.
  const problem = new Error('');
  return new Promise((resolve, reject) => {
    calls.set(++lastId, { resolve, reject, problem });
    send(JSON.stringify({ id: lastId, sql, values }));
  });
}

export const db = {
  all: (sql, ...params) => call(sql, params).then(({ rows }) => rows ?? []),
  get: (sql, ...params) => call(sql, params).then(({ rows }) => rows?.[0]),
  run: (sql, ...params) => call(sql, params).then(({ changes, lastInsertRowid }) => ({ changes, lastInsertRowid })),
  exec: (sql) => call(sql, null).then(() => undefined),
  prepare() { throw new TypeError('This database has no prepare(). Use await with db.get(), db.all(), db.run() or db.exec()'); },
};
`;

interface Task {
  id: number;
  sql: string;
  values: SqlValues | null;
  /** The server gets its reply after the last statement of a call. */
  last: boolean;
}

/** One of the two servers. It keeps running, and gets a new connection for each run. */
class Server {
  context!: QuickJSContext;
  connection: Connection | null = null;
  tasks: Task[] = [];
  waits = false;
  answer: ServerAnswer | null = null;
}

export async function runConcurrent({ createEngine, sqlite }: Required<Engines>, job: ConcurrentJob, timeLimitMs = TIME_LIMIT_MS): Promise<ConcurrentOutcome> {
  const { files, entry, cases } = job;
  let deadline = Infinity;
  let stopped = false;
  const shouldStop = () => (stopped ||= Date.now() > deadline);

  try {
    const engines = [await createEngine(), await createEngine()];
    deadline = Date.now() + timeLimitMs;
    const servers = engines.map((engine) => {
      const server = new Server();
      const functions = {
        __send: (text: string) => {
          if (!server.connection) throw new Error('Use the database only while the server handles a request');
          const { id, sql, values } = JSON.parse(text) as { id: number; sql: string; values: SqlValues | null };
          const statements = values === null ? splitStatements(sql) : [sql];
          server.tasks.push(...statements.map((statement, i) => ({ id, sql: statement, values, last: i === statements.length - 1 })));
        },
      };
      server.context = startServer(engine, { files: { ...files, 'db.js': ASYNC_DB_JS }, entry, functions, shouldStop });
      return server;
    });

    const results = cases.map((entry) => {
      const setup = new sqlite.Database();
      setup.run(entry.database);
      const file = setup.export();
      setup.close();
      const runWith = (schedule: Schedule) => {
        if (shouldStop()) throw new ServerError(STOPPED, '');
        return runOnce(servers, new SharedDatabase(sqlite, file), entry.requests, schedule, job);
      };
      return entry.schedule === 'all' ? runAll(runWith) : [runWith(entry.schedule)];
    });
    return stopped ? { ok: false, error: STOPPED } : { ok: true, cases: results };
  } catch (problem) {
    if (!(problem instanceof ServerError)) return { ok: false, error: CRASHED };
    return { ok: false, error: stopped ? STOPPED : locate(problem.text, problem.stack ?? '', entry) };
  }
}

/** Stops the first server after each of its statements, lets the second one run for a while, and then continues. */
function runAll(runWith: (schedule: Schedule) => ConcurrentRun): ConcurrentRun[] {
  const first = runWith([]);
  const [own, other] = [0, 1].map((server) => first.timeline.filter((event) => event.type === 'statement' && event.server === server).length);
  const schedules = Array.from({ length: own! }, (_, i) => Array.from({ length: other! }, (_, j) => [i, j + 1])).flat();
  return [first, ...schedules.slice(0, MAX_SCHEDULES).map(runWith)];
}

function runOnce(servers: Server[], database: SharedDatabase, requests: ServerRequest[], schedule: Schedule, { entry, inspect }: ConcurrentJob): ConcurrentRun {
  const timeline: TimelineEvent[] = [];
  let statements = 0;

  function finishIfDone(server: Server, index: number) {
    if (server.tasks.length > 0) return;
    server.connection!.close();
    server.connection = null;
    server.answer = readAnswer(server.context, entry);
    timeline.push({ server: index, type: 'answer', status: server.answer.status });
  }

  /** Runs the next statement of a server. Returns false if it is done or has to wait. */
  function step(index: number): boolean {
    const server = servers[index]!;
    const task = server.tasks[0];
    if (!task || !server.connection) return false;
    const reply = server.connection.execute(task.sql, task.values);
    const { sql } = task;
    const values = task.values ?? [];
    if (reply === WAITS) {
      if (!server.waits) timeline.push({ server: index, type: 'wait', sql, values });
      server.waits = true;
      return false;
    }
    if (++statements > MAX_STATEMENTS) throw new ServerError(`The servers sent more than ${MAX_STATEMENTS} statements for two requests. Check your code for a loop that never ends.`, '');
    server.waits = false;
    timeline.push({ server: index, type: 'statement', sql, values, rows: reply.rows ?? [], changes: reply.changes ?? 0, error: reply.error ?? null });
    // After an error, the other statements of the same call do not run.
    server.tasks = server.tasks.slice(1).filter((other) => !reply.error || other.id !== task.id);
    if (task.last || reply.error) callServer(server.context, '__settle', JSON.stringify({ id: task.id, ...reply }));
    finishIfDone(server, index);
    return true;
  }

  servers.forEach((server, i) => {
    Object.assign(server, { connection: new Connection(database), tasks: [], waits: false, answer: null });
    sendRequest(server.context, requests[i]!);
    finishIfDone(server, i);
  });
  schedule.forEach((count, i) => {
    for (let n = 0; n < count && step(i % 2); n++);
  });
  while (step(0) || step(1));

  const state = readState(database.main, inspect);
  database.main.close();
  return { timeline, answers: servers.map((server) => server.answer!), state };
}

/** Splits a script into its statements. A part with a mistake stays together, and reports its error when it runs. */
function splitStatements(script: string): string[] {
  const parts = script.split(';').reduce<string[]>((found, part) => {
    const open = found.at(-1);
    // A semicolon inside quotes does not end a statement.
    if (open !== undefined && (open.match(/'/g)?.length ?? 0) % 2 === 1) return [...found.slice(0, -1), `${open};${part}`];
    return [...found, part];
  }, []);
  const statements = parts.filter((part) => part.trim());
  return statements.length > 0 ? statements : [script];
}
