import type { QuickJSWASMModule } from 'quickjs-emscripten-core';
import type { Database, SqlJsStatic } from 'sql.js';
import { CRASHED, locate, readAnswer, sendRequest, ServerError, startServer } from './engine';
import { DB_JS, SQL_JS } from './serverFiles';
import { readNumber, tryStatement, type SqlValues } from './sql';

export interface ServerRequest {
  method: string;
  /** With the query string, if there is one. */
  path: string;
  cookies: Record<string, string>;
  headers?: Record<string, string>;
  /** Sent as JSON. */
  body?: unknown;
  /** Address of the computer that sends the request. */
  ip?: string;
  /** The server loses power right after its first statement that changes data, and starts again before the next request. */
  powerCut?: boolean;
  /** What the clock of the server shows during this request, in milliseconds. Without it, the server has the real time. */
  time?: number;
}

/**
 * One server with its own files, which answers the requests one after the other.
 * The files can import app.js for routes and db.js for data. Without a database, db.js reads the tables of data.js.
 */
export interface ServerJob {
  files: Record<string, string>;
  /** The file that registers the routes. */
  entry: string;
  /** The file of the learner, if this is not the entry. Errors in it are reported with their line. */
  solution?: string;
  requests: ServerRequest[];
  /** SQL that creates the database. The code can then run SQL statements with db.js. */
  database?: string;
  /** Queries that the page runs after each request, by name. The code does not see them. */
  inspect?: Record<string, string>;
}

/** One statement that the code sent to the database. */
export interface SqlCall {
  sql: string;
  /** Values that were sent apart from the statement, by position or by name. */
  values: unknown[] | Record<string, unknown>;
  rows: number;
  /** Number of rows that the statement added, changed or deleted. */
  changes: number;
  error: string | null;
}

export interface ServerAnswer {
  /** Null when the server never answered. */
  status: number | null;
  body: string | null;
  logs: string[];
  /** An error that the code did not handle. */
  error: string | null;
  /** Ids of the rows that the code read, by table. */
  observed: Record<string, number[]>;
  sql: SqlCall[];
  /** What modeled parts of the server reported, such as a cache or a mail service. Each scenario defines its own notes. */
  notes: unknown[];
  /** The server lost its power during this request. */
  powerCut?: boolean;
  /** The code started a transaction and did not end it. */
  openTransaction?: boolean;
  /** Results of the queries in "inspect". */
  state?: Record<string, Row[]>;
}

export type Row = Record<string, string | number | null>;

export type ServerOutcome = { ok: true; answers: ServerAnswer[] } | { ok: false; error: string };

export const TIME_LIMIT_MS = 1000;
export const STOPPED = `The server was stopped after ${TIME_LIMIT_MS / 1000} second. Check your code for a loop that never ends.`;

export interface Engines {
  /** Creates a new instance of the WebAssembly module. */
  createEngine: () => Promise<QuickJSWASMModule>;
  /** Needed only for jobs with a database. */
  sqlite?: SqlJsStatic;
}

/**
 * Starts the server in a new QuickJS engine and sends the requests to it.
 * The engine is used once and never disposed: after some errors QuickJS cannot free its memory
 * and aborts. The garbage collector removes the whole instance instead.
 * The only way out of it is SQL for its own database in memory.
 */
export async function runServer({ createEngine, sqlite }: Engines, { files, entry, solution = entry, requests, database, inspect }: ServerJob, timeLimitMs = TIME_LIMIT_MS): Promise<ServerOutcome> {
  let deadline = Infinity;
  let stopped = false;
  let power: 'on' | 'cut after the next change' | 'off' = 'on';
  const isOff = () => power === 'off';

  const db = database === undefined ? undefined : new sqlite!.Database();
  const functions = db && {
    __sql: (sql: string, values: string) => {
      const result = runSql(db, sql, JSON.parse(values));
      if (power !== 'on' && result.changed > 0) power = 'off';
      return JSON.stringify({ ...result, off: isOff() });
    },
  };
  const start = (engine: QuickJSWASMModule) =>
    startServer(engine, { files: { ...files, 'db.js': db ? SQL_JS : DB_JS }, entry, functions: functions ?? {}, shouldStop: () => isOff() || (stopped ||= Date.now() > deadline) });

  try {
    const engine = await createEngine();
    deadline = Date.now() + timeLimitMs;
    db?.run(database!);
    let context = start(engine);
    const answers: ServerAnswer[] = [];
    for (const { powerCut, ...request } of requests) {
      if (powerCut) power = 'cut after the next change';
      try {
        sendRequest(context, request);
      } catch (problem) {
        if (!isOff()) throw problem;
      }
      const hadPowerCut = isOff();
      power = 'on';
      const answer = readAnswer(context, solution);
      if (hadPowerCut) {
        // SQLite removes the changes of an open transaction when it opens the file again.
        if (hasOpenTransaction(db!)) db!.run('ROLLBACK');
        context = start(await createEngine());
      }
      answers.push({
        ...answer,
        ...(powerCut && { powerCut: hadPowerCut }),
        ...(inspect && { openTransaction: hasOpenTransaction(db!), state: readState(db!, inspect) }),
      });
    }
    // An async handler can catch the interruption and still answer.
    return stopped ? { ok: false, error: STOPPED } : { ok: true, answers };
  } catch (problem) {
    if (!(problem instanceof ServerError)) return { ok: false, error: CRASHED };
    return { ok: false, error: stopped ? STOPPED : locate(problem.text, problem.stack ?? '', solution) };
  } finally {
    db?.close();
  }
}

/** SQLite has no function for this. But it refuses to start a second transaction. */
function hasOpenTransaction(db: Database): boolean {
  try {
    db.run('BEGIN');
  } catch {
    return true;
  }
  db.run('ROLLBACK');
  return false;
}

/** Runs a statement. "changed" counts its rows, also when an error stopped a later statement of the same text. */
function runSql(db: Database, sql: string, values: SqlValues | null) {
  const before = readNumber(db, 'SELECT total_changes()');
  const result = tryStatement(db, sql, values);
  return { ...result, changed: readNumber(db, 'SELECT total_changes()') - before };
}

export function readState(db: Database, queries: Record<string, string>): Record<string, Row[]> {
  return Object.fromEntries(Object.entries(queries).map(([name, sql]) => {
    const { rows, error } = tryStatement(db, sql, []);
    if (error) throw new ServerError(`This page cannot read the ${name} any more. SQLite: ${error}`, '');
    return [name, rows ?? []];
  }));
}

