// The three-player engine in the browser: the patched ocgcore build (tools/onslaught_engine) behind the stock wrapper.
import createCore from "../../vendor/package/dist/index.js";

const WASM = new URL(
  "../../vendor/onslaught/ocgcore.sync.wasm",
  import.meta.url,
);
let wasmBytes = null;

// A new core, one per duel. The wasm itself is fetched once.
export async function createOnslaughtCore() {
  wasmBytes ??= fetch(WASM).then((response) => {
    if (!response.ok) throw Error("The three-player engine is missing.");
    return response.arrayBuffer();
  });
  try {
    return await createCore({ sync: true, wasmBinary: await wasmBytes });
  } catch (error) {
    wasmBytes = null;
    throw error;
  }
}
