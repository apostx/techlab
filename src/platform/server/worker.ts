import baseVariant from '@jitl/quickjs-wasmfile-release-sync';
import wasmUrl from '@jitl/quickjs-wasmfile-release-sync/wasm?url';
import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core';
import { serveJobs } from '../worker/serve';
import { runServer, type ServerJob, type ServerOutcome } from './run';

async function loadSqlite() {
  const [{ default: initSqlJs }, { default: sqliteUrl }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')]);
  return initSqlJs({ locateFile: () => sqliteUrl });
}

void serveJobs<ServerJob, ServerOutcome>(async () => {
  // Compiled once. Every job then gets its own instance.
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`Status ${response.status}`);
  const variant = newVariant(baseVariant, { wasmModule: await WebAssembly.compile(await response.arrayBuffer()) });
  // The client names the worker after what it needs, so that only these scenarios load SQLite.
  const sqlite = self.name === 'sqlite' ? await loadSqlite() : undefined;
  return (job) => runServer({ createEngine: () => newQuickJSWASMModuleFromVariant(variant), sqlite }, job);
});
