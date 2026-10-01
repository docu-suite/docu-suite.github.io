/// <reference lib="webworker" />

type Input = { base: string; name: string; bytes: ArrayBuffer; strict: boolean };
type Engine = {
  default: () => Promise<{ memory: WebAssembly.Memory }>;
  analyze_report: (name: string, bytes: Uint8Array, strict: boolean) => string;
};

self.onmessage = async ({ data }: MessageEvent<Input>) => {
  try {
    const moduleUrl = new URL(`${data.base}wasm/docu_wasm.js`, self.location.origin).href;
    const engine = await import(/* @vite-ignore */ moduleUrl) as Engine;
    const wasm = await engine.default();
    self.postMessage({ type: 'phase', text: 'Analyzing document...' });
    const start = performance.now();
    const json = engine.analyze_report(data.name, new Uint8Array(data.bytes), data.strict);
    if (json.length > 16 * 1024 * 1024) throw new Error('Report exceeds the browser output limit. Use the CLI for this document.');
    self.postMessage({ type: 'result', json, elapsed: performance.now() - start, memory: wasm.memory.buffer.byteLength });
  } catch (error) {
    const message = error instanceof WebAssembly.RuntimeError
      ? 'The WASM engine stopped (parser panic or resource limit). Try this document with the CLI.'
      : error instanceof Error ? error.message : String(error);
    self.postMessage({ type: 'error', message });
  }
};
