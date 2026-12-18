// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/// <reference lib="webworker" />
/**
 * Speech-to-text worker (Whisper via Transformers.js). Runs fully on the device once the model is cached.
 * Messages in:  { type: 'load', id, model, ortBase } | { type: 'transcribe', id, audio: Float32Array, language?, task? }
 * Messages out: { type: 'progress', file, loaded, total } | { type: 'loaded', id } | { type: 'result', id, text, language? } | { type: 'error', id, message }
 */
import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

type Asr = (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>;
let asr: Asr | null = null;
let current = '';

function pointOrtToApp(ortBase: string) {
  const w = (env.backends.onnx as { wasm?: { wasmPaths?: unknown } }).wasm;
  if (!w) return;
  const swap = (u: string) => u.replace(/^https:\/\/cdn\.jsdelivr\.net\/npm\/onnxruntime-web@[^/]+\/dist\//, ortBase);
  const p = w.wasmPaths as { mjs?: string; wasm?: string } | string | undefined;
  if (p && typeof p === 'object') w.wasmPaths = { mjs: swap(p.mjs ?? ''), wasm: swap(p.wasm ?? '') };
  else w.wasmPaths = { mjs: ortBase + 'ort-wasm-simd-threaded.asyncify.mjs', wasm: ortBase + 'ort-wasm-simd-threaded.asyncify.wasm' };
}

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      if (current !== m.model) {
        pointOrtToApp(m.ortBase);
        asr = null;
        asr = (await pipeline('automatic-speech-recognition', m.model, {
          dtype: 'q8',
          device: 'wasm',
          progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
            if (p.status === 'progress') self.postMessage({ type: 'progress', file: p.file, loaded: p.loaded, total: p.total });
          }
        })) as unknown as Asr;
        current = m.model;
      }
      self.postMessage({ type: 'loaded', id: m.id });
    } else if (m.type === 'transcribe') {
      if (!asr) throw new Error('Speech model is not loaded');
      const out = await asr(m.audio, {
        language: m.language || null,
        task: m.task || 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5
      });
      const text = (Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text).replace(/\s+/g, ' ').trim();
      self.postMessage({ type: 'result', id: m.id, text });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: m.id, message: String((err as Error)?.message ?? err) });
  }
};
