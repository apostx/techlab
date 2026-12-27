import type { QuickJSContext, QuickJSHandle, QuickJSWASMModule } from 'quickjs-emscripten-core';
import { APP_JS, MAIN_JS, RECORDER_JS } from './serverFiles';
import type { ServerAnswer, ServerRequest } from './run';

const MEMORY_LIMIT = 32 * 1024 * 1024;
const STACK_LIMIT = 128 * 1024;

export const CRASHED = 'The server crashed. Check your code for a function that calls itself without an end, or for a list that never stops growing.';

interface Options {
  /** Files that the code can import, with db.js. */
  files: Record<string, string>;
  /** The file that registers the routes. */
  entry: string;
  /** Functions of this page that db.js calls. They receive and return text. */
  functions: Record<string, (...args: string[]) => string | void>;
  /** The engine asks this often while code runs. True stops the code. */
  shouldStop: () => boolean;
}

/** Starts a server in a QuickJS engine. The code cannot reach the network, this page or saved data. */
export function startServer(engine: QuickJSWASMModule, { files, entry, functions, shouldStop }: Options): QuickJSContext {
  const modules: Record<string, string> = { ...files, 'recorder.js': RECORDER_JS, 'app.js': APP_JS };
  const runtime = engine.newRuntime();
  runtime.setMemoryLimit(MEMORY_LIMIT);
  runtime.setMaxStackSize(STACK_LIMIT);
  runtime.setInterruptHandler(shouldStop);
  runtime.setModuleLoader(
    (name) => (Object.hasOwn(modules, name) ? modules[name]! : { error: new Error(`There is no file ${name} on this server`) }),
    (_from, requested) => requested.replace(/^\.\//, ''),
  );
  const context = runtime.newContext();
  for (const [name, work] of Object.entries(functions)) {
    const handler = context.newFunction(name, (...args) => {
      const result = work(...args.map((arg) => context.getString(arg)));
      return result === undefined ? context.undefined : context.newString(result);
    });
    context.setProp(context.global, name, handler);
  }
  runCode(context, MAIN_JS, 'main.js', 'module');
  runCode(context, `import './${entry}';`, 'start.js', 'module');
  return context;
}

/** Calls a global function of the server with a text, and everything that waits for a promise after it. */
export const callServer = (context: QuickJSContext, name: string, ...args: string[]) =>
  void runCode(context, `${name}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`, 'request.js', 'global');

/** Sends a request to the server. */
export const sendRequest = (context: QuickJSContext, request: ServerRequest) => callServer(context, 'serve', JSON.stringify(request));

/** What happened since the last request arrived. */
export function readAnswer(context: QuickJSContext, solution: string): ServerAnswer {
  const record = JSON.parse(runCode(context, 'JSON.stringify(record)', 'record.js', 'global') as string);
  return { ...record, error: record.error && locate(record.error.text, record.error.stack, solution) };
}

/** Adds the line in the learner's file to an error message. */
export function locate(text: string, stack: string, file: string): string {
  const line = stack.split(`${file}:`)[1]?.match(/^\d+/)?.[0];
  return line ? `${text} (${file}, line ${line})` : text;
}

export class ServerError extends Error {
  constructor(readonly text: string, stack: string) {
    super(text);
    this.stack = stack;
  }
}

/** Runs code and everything that waits for a promise. Returns the value of a script. */
function runCode(context: QuickJSContext, code: string, name: string, type: 'module' | 'global'): unknown {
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
