// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/// <reference lib="webworker" />
/**
 * v0.5: optional on-device AI (Transformers.js). Two jobs, each with its own model:
 *   - 'summary': a small instruction-tuned language model writes a lead summary from the notes.
 *   - 'vision':  Florence-2 reads a card photo (printed or handwritten) and returns text lines with their boxes.
 * Models are downloaded once from Hugging Face and kept in the browser cache; after that no network is used.
 * Messages in:  { type: 'load', id, job, model, device, dtype, ortBase }
 *               { type: 'summarize', id, prompt, system, maxTokens }
 *               { type: 'read', id, image: Blob }
 * Messages out: { type: 'progress', file, loaded, total } | { type: 'loaded', id } | { type: 'result', id, ... } | { type: 'error', id, message }
 */
import { pipeline, env, AutoProcessor, Florence2ForConditionalGeneration, RawImage } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

type Gen = (msgs: { role: string; content: string }[], opts: Record<string, unknown>) => Promise<{ generated_text: { role: string; content: string }[] | string }[]>;
let gen: Gen | null = null;
let genModel = '';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let vis: { model: any; processor: any } | null = null;
let visModel = '';

function pointOrtToApp(ortBase: string) {
  const w = (env.backends.onnx as { wasm?: { wasmPaths?: unknown } }).wasm;
  if (!w) return;
  const swap = (u: string) => u.replace(/^https:\/\/cdn\.jsdelivr\.net\/npm\/onnxruntime-web@[^/]+\/dist\//, ortBase);
  const p = w.wasmPaths as { mjs?: string; wasm?: string } | string | undefined;
  if (p && typeof p === 'object') w.wasmPaths = { mjs: swap(p.mjs ?? ''), wasm: swap(p.wasm ?? '') };
  else w.wasmPaths = { mjs: ortBase + 'ort-wasm-simd-threaded.asyncify.mjs', wasm: ortBase + 'ort-wasm-simd-threaded.asyncify.wasm' };
}

const progress = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
  if (p.status === 'progress') self.postMessage({ type: 'progress', file: p.file, loaded: p.loaded, total: p.total });
};

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      pointOrtToApp(m.ortBase);
      if (m.job === 'summary' && genModel !== m.model) {
        gen = null;
        gen = (await pipeline('text-generation', m.model, { dtype: m.dtype, device: m.device, progress_callback: progress })) as unknown as Gen;
        genModel = m.model;
      }
      if (m.job === 'vision' && visModel !== m.model) {
        vis = null;
        const model = await Florence2ForConditionalGeneration.from_pretrained(m.model, {
          dtype: m.dtype,
          device: m.device,
          progress_callback: progress
        });
        const processor = await AutoProcessor.from_pretrained(m.model, { progress_callback: progress });
        vis = { model, processor };
        visModel = m.model;
      }
      self.postMessage({ type: 'loaded', id: m.id });
    } else if (m.type === 'summarize') {
      if (!gen) throw new Error('Summary model is not loaded');
      const out = await gen(
        [
          { role: 'system', content: m.system },
          { role: 'user', content: m.prompt }
        ],
        { max_new_tokens: m.maxTokens ?? 140, do_sample: false, repetition_penalty: 1.1 }
      );
      const g = out[0]?.generated_text;
      const text = Array.isArray(g) ? g[g.length - 1]?.content ?? '' : String(g ?? '');
      self.postMessage({ type: 'result', id: m.id, text: text.trim() });
    } else if (m.type === 'read') {
      if (!vis) throw new Error('Smart scan model is not loaded');
      const image = await RawImage.fromBlob(m.image);
      const task = '<OCR_WITH_REGION>';
      const prompts = vis.processor.construct_prompts(task);
      const inputs = await vis.processor(image, prompts);
      const ids = await vis.model.generate({ ...inputs, max_new_tokens: 512 });
      const raw = vis.processor.batch_decode(ids, { skip_special_tokens: false })[0];
      const res = vis.processor.post_process_generation(raw, task, image.size)[task] as { labels: string[]; quad_boxes: number[][] };
      const lines = (res?.labels ?? []).map((label, i) => {
        const q = res.quad_boxes[i] ?? [];
        const xs = [q[0], q[2], q[4], q[6]].filter((v) => typeof v === 'number');
        const ys = [q[1], q[3], q[5], q[7]].filter((v) => typeof v === 'number');
        const x = Math.min(...xs), y = Math.min(...ys);
        return { text: String(label).replace(/<\/?s>|<pad>/g, '').trim(), x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, score: 0.9 };
      }).filter((l) => l.text);
      self.postMessage({ type: 'result', id: m.id, lines, width: image.width, height: image.height });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: m.id, message: String((err as Error)?.message ?? err) });
  }
};
