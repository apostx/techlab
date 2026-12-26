import type { QuickJSContext, QuickJSHandle, QuickJSWASMModule } from 'quickjs-emscripten-core';
import { APP_JS, DB_JS, MAIN_JS, RECORDER_JS } from './serverFiles';

export interface ServerRequest {
  method: string;
  path: string;
  cookies: Record<string, string>;
}

/**
 * One server with its own files, which answers the requests one after the other.
 * The files can import app.js for routes. With a data.js they can also import db.js to read its tables.
 */
export interface ServerJob {
  files: Record<string, string>;
  /** The file that registers the routes. Errors in it are reported with their line. */
  entry: string;
  requests: ServerRequest[];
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
}

export type ServerOutcome = { ok: true; answers: ServerAnswer[] } | { ok: false; error: string };

export const TIME_LIMIT_MS = 1000;
const MEMORY_LIMIT = 32 * 1024 * 1024;
const STACK_LIMIT = 128 * 1024;

export const CRASHED = 'The server crashed. Check your code for a function that calls itself without an end, or for a list that never stops growing.';
export const STOPPED = `The server was stopped after ${TIME_LIMIT_MS / 1000} second. Check your code for a loop that never ends.`;

/** Adds the line in the learner's file to an error message. */
function locate(text: string, stack: string, entry: string): string {
  const line = stack.split(`${entry}:`)[1]?.match(/^\d+/)?.[0];
  return line ? `${text} (${entry}, line ${line})` : text;
}

/** Creates a new instance of the WebAssembly module. */
export type EngineFactory = () => Promise<QuickJSWASMModule>;

/**
 * Starts the server in a new QuickJS engine and sends the requests to it.
 * The engine is used once and never disposed: after some errors QuickJS cannot free its memory
 * and aborts. The garbage collector removes the whole instance instead.
 * The code gets no function of the host: it cannot reach the network, this page or saved data.
 */
export async function runServer(createEngine: EngineFactory, { files, entry, requests }: ServerJob, timeLimitMs = TIME_LIMIT_MS): Promise<ServerOutcome> {
  const runtime = (await createEngine()).newRuntime();
  runtime.setMemoryLimit(MEMORY_LIMIT);
  runtime.setMaxStackSize(STACK_LIMIT);
  const deadline = Date.now() + timeLimitMs;
  let stopped = false;
  runtime.setInterruptHandler(() => (stopped ||= Date.now() > deadline));

  const modules: Record<string, string> = { ...files, 'recorder.js': RECORDER_JS, 'app.js': APP_JS, 'db.js': DB_JS };
  runtime.setModuleLoader(
    (name) => (Object.hasOwn(modules, name) ? modules[name]! : { error: new Error(`There is no file ${name} on this server`) }),
    (_from, requested) => requested.replace(/^\.\//, ''),
  );

  const context = runtime.newContext();
  try {
    run(context, MAIN_JS, 'main.js');
    run(context, `import './${entry}';`, 'start.js');
    const answers = requests.map((request) => {
      run(context, `serve(${JSON.stringify(JSON.stringify(request))})`, 'request.js', 'global');
      const record = JSON.parse(run(context, 'JSON.stringify(record)', 'record.js', 'global') as string);
      return { ...record, error: record.error && locate(record.error.text, record.error.stack, entry) };
    });
    // An async handler can catch the interruption and still answer.
    return stopped ? { ok: false, error: STOPPED } : { ok: true, answers };
  } catch (problem) {
    if (!(problem instanceof ServerError)) return { ok: false, error: CRASHED };
    return { ok: false, error: stopped ? STOPPED : locate(problem.text, problem.stack ?? '', entry) };
  }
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
