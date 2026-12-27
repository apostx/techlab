import baseVariant from '@jitl/quickjs-wasmfile-release-sync';
import wasmUrl from '@jitl/quickjs-wasmfile-release-sync/wasm?url';
import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core';

/** Loads QuickJS in a worker. It is compiled once, and every server then gets its own instance. */
export async function loadQuickJS() {
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`Status ${response.status}`);
  const variant = newVariant(baseVariant, { wasmModule: await WebAssembly.compile(await response.arrayBuffer()) });
  return () => newQuickJSWASMModuleFromVariant(variant);
}

export async function loadSqlite() {
  const [{ default: initSqlJs }, { default: sqliteUrl }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')]);
  return initSqlJs({ locateFile: () => sqliteUrl });
}
