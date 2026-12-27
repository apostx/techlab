import type { QuickJSContext, QuickJSHandle, QuickJSWASMModule } from 'quickjs-emscripten-core';
import type { Database, SqlJsStatic } from 'sql.js';
import { APP_JS, DB_JS, MAIN_JS, RECORDER_JS, SQL_JS } from './serverFiles';

export interface ServerRequest {
  method: string;
  /** With the query string, if there is one. */
  path: string;
  cookies: Record<string, string>;
  headers?: Record<string, string>;
  /** Sent as JSON. */
  body?: unknown;
  /** The server loses power right after its first statement that changes data, and starts again before the next request. */
  powerCut?: boolean;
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
const MEMORY_LIMIT = 32 * 1024 * 1024;
const STACK_LIMIT = 128 * 1024;

export const CRASHED = 'The server crashed. Check your code for a function that calls itself without an end, or for a list that never stops growing.';
export const STOPPED = `The server was stopped after ${TIME_LIMIT_MS / 1000} second. Check your code for a loop that never ends.`;

/** Adds the line in the learner's file to an error message. */
function locate(text: string, stack: string, file: string): string {
  const line = stack.split(`${file}:`)[1]?.match(/^\d+/)?.[0];
  return line ? `${text} (${file}, line ${line})` : text;
}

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
 * The code cannot reach the network, this page or saved data. Its only way out is SQL for its own database in memory.
 */
export async function runServer({ createEngine, sqlite }: Engines, { files, entry, solution = entry, requests, database, inspect }: ServerJob, timeLimitMs = TIME_LIMIT_MS): Promise<ServerOutcome> {
  let deadline = Infinity;
  let stopped = false;
  let power: 'on' | 'cut after the next change' | 'off' = 'on';
  const isOff = () => power === 'off';

  const modules: Record<string, string> = { ...files, 'recorder.js': RECORDER_JS, 'app.js': APP_JS, 'db.js': database === undefined ? DB_JS : SQL_JS };
  const db = database === undefined ? undefined : new sqlite!.Database();

  function start(engine: QuickJSWASMModule): QuickJSContext {
    const runtime = engine.newRuntime();
    runtime.setMemoryLimit(MEMORY_LIMIT);
    runtime.setMaxStackSize(STACK_LIMIT);
    runtime.setInterruptHandler(() => isOff() || (stopped ||= Date.now() > deadline));
    runtime.setModuleLoader(
      (name) => (Object.hasOwn(modules, name) ? modules[name]! : { error: new Error(`There is no file ${name} on this server`) }),
      (_from, requested) => requested.replace(/^\.\//, ''),
    );
    const context = runtime.newContext();
    if (db) {
      const handler = context.newFunction('__sql', (sql, values) => {
        const result = runSql(db, context.getString(sql), JSON.parse(context.getString(values)));
        if (power !== 'on' && result.changed > 0) power = 'off';
        return context.newString(JSON.stringify({ ...result, off: isOff() }));
      });
      context.setProp(context.global, '__sql', handler);
    }
    run(context, MAIN_JS, 'main.js');
    run(context, `import './${entry}';`, 'start.js');
    return context;
  }

  try {
    const engine = await createEngine();
    deadline = Date.now() + timeLimitMs;
    db?.run(database!);
    let context = start(engine);
    const answers: ServerAnswer[] = [];
    for (const { powerCut, ...request } of requests) {
      if (powerCut) power = 'cut after the next change';
      try {
        run(context, `serve(${JSON.stringify(JSON.stringify(request))})`, 'request.js', 'global');
      } catch (problem) {
        if (!isOff()) throw problem;
      }
      const hadPowerCut = isOff();
      power = 'on';
      const record = JSON.parse(run(context, 'JSON.stringify(record)', 'record.js', 'global') as string);
      if (hadPowerCut) {
        // SQLite removes the changes of an open transaction when it opens the file again.
        if (hasOpenTransaction(db!)) db!.run('ROLLBACK');
        context = start(await createEngine());
      }
      answers.push({
        ...record,
        error: record.error && locate(record.error.text, record.error.stack, solution),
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

type SqlValues = (string | number | null)[] | Row;

const MAX_ROWS = 1000;

const number = (db: Database, sql: string) => db.exec(sql)[0]!.values[0]![0] as number;

/** Runs a statement. "changed" counts its rows, also when an error stopped a later statement of the same text. */
function runSql(db: Database, sql: string, values: SqlValues | null) {
  const before = number(db, 'SELECT total_changes()');
  const result = tryStatement(db, sql, values);
  return { ...result, changed: number(db, 'SELECT total_changes()') - before };
}

function tryStatement(db: Database, sql: string, values: SqlValues | null) {
  try {
    // db.exec() has no values and can contain several statements.
    if (values === null) {
      db.run(sql);
      return {};
    }
    const statement = db.prepare(sql);
    try {
      // Named values work with each prefix that SQLite knows.
      statement.bind(Array.isArray(values) ? values : Object.fromEntries(Object.entries(values).flatMap(([name, value]) => [':', '@', '$'].map((prefix) => [prefix + name, value]))));
      const rows = [];
      while (rows.length < MAX_ROWS && statement.step()) rows.push(statement.getAsObject());
      return { rows, changes: db.getRowsModified(), lastInsertRowid: number(db, 'SELECT last_insert_rowid()') };
    } finally {
      statement.free();
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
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

function readState(db: Database, queries: Record<string, string>): Record<string, Row[]> {
  return Object.fromEntries(Object.entries(queries).map(([name, sql]) => {
    const { rows, error } = tryStatement(db, sql, []);
    if (error) throw new ServerError(`This page cannot read the ${name} any more. SQLite: ${error}`, '');
    return [name, rows as Row[]];
  }));
}

class ServerError extends Error {
  constructor(readonly text: string, stack: string) {
    super(text);
    this.stack = stack;
  }
}

/** Runs code and everything that waits for a promise. Returns the value of a script. */
function run(context: QuickJSContext, code: string, name: string, type: 'module' | 'global' = 'module'): unknown {
  const take = (handle: QuickJSHandle) => handle.consume((value) => context.dump(value));

  const result = context.evalCode(code, name, { type });
  if (result.error) throw toServerError(take(result.error));

  return result.value.consume((value) => {
    const jobs = context.runtime.executePendingJobs();
    if (jobs.error) throw toServerError(take(jobs.error));

    // A module that uses await at the top gives a promise.
    const state = context.getPromiseState(value);
    if (state.type === 'rejected') throw toServerError(take(state.error));
    if (state.type === 'fulfilled' && !state.notAPromise) state.value.dispose();
    return type === 'global' ? context.dump(value) : undefined;
  });
}

function toServerError(error: unknown): ServerError {
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const { name, message, stack } = error as { name?: string; message: string; stack?: string };
    return new ServerError(`${name ?? 'Error'}: ${message}`, stack ?? '');
  }
  return new ServerError(String(error), '');
}
