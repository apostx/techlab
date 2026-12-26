import baseVariant from '@jitl/quickjs-wasmfile-release-sync';
import wasmUrl from '@jitl/quickjs-wasmfile-release-sync/wasm?url';
import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core';
import { serveJobs } from '../../../platform/worker/serve';
import { runServer, type ServerJob, type ServerOutcome } from './run';

void serveJobs<ServerJob, ServerOutcome>(async () => {
  // Compiled once. Every job then gets its own instance.
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`Status ${response.status}`);
  const variant = newVariant(baseVariant, { wasmModule: await WebAssembly.compile(await response.arrayBuffer()) });
  return (job) => runServer(() => newQuickJSWASMModuleFromVariant(variant), job);
});
