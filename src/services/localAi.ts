// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.5: optional on-device AI models, downloaded on request from Settings > AI features.
 *   - Summary writer: a small language model (Qwen2.5 0.5B Instruct, 4-bit). Fast with WebGPU, slow but usable without.
 *   - Smart scan: Florence-2 reads handwriting and hard cards when the normal card reader is unsure.
 * Both run in a worker and work with no network once downloaded. Without them the app uses its rule-based
 * summary and the normal card reader, so nothing depends on these.
 */
import type { OcrLine } from '../parse/types';
import { DEMO } from '../demo/flag';

export type AiJob = 'summary' | 'vision';
export interface AiModel { job: AiJob; id: string; label: string; approxMB: number; dtypeGpu: unknown; dtypeCpu: unknown; needsGpu: boolean }

export const AI_MODELS: AiModel[] = [
  { job: 'summary', id: 'onnx-community/Qwen2.5-0.5B-Instruct', label: 'Summary writer (Qwen2.5 0.5B)', approxMB: 480, dtypeGpu: 'q4f16', dtypeCpu: 'q4', needsGpu: false },
  {
    job: 'vision', id: 'onnx-community/Florence-2-base-ft', label: 'Smart scan for handwriting (Florence-2)', approxMB: 270,
    dtypeGpu: { embed_tokens: 'fp16', vision_encoder: 'fp16', encoder_model: 'q4', decoder_model_merged: 'q4' },
    dtypeCpu: { embed_tokens: 'fp32', vision_encoder: 'fp32', encoder_model: 'q8', decoder_model_merged: 'q8' },
    needsGpu: false
  }
];
const TF_CACHE = 'transformers-cache';
const READY_KEY = 'ai-ready:';

export function aiModel(job: AiJob): AiModel {
  return AI_MODELS.find((m) => m.job === job)!;
}

export function hasWebGpu(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator && !!(navigator as unknown as { gpu?: unknown }).gpu;
}

export async function isAiReady(job: AiJob): Promise<boolean> {
  if (DEMO) return false; // v0.9: the preview uses the rule-based summary and the normal card reader
  const m = aiModel(job);
  if (typeof localStorage === 'undefined' || typeof caches === 'undefined' || localStorage.getItem(READY_KEY + m.id) !== '1') return false;
  const keys = await (await caches.open(TF_CACHE)).keys();
  return keys.some((k) => k.url.includes('/' + m.id + '/') && /\.onnx/.test(k.url));
}

export async function removeAiModel(job: AiJob) {
  const m = aiModel(job);
  localStorage.removeItem(READY_KEY + m.id);
  if (loaded[job] === m.id) { worker?.terminate(); worker = null; loaded.summary = loaded.vision = ''; }
  const c = await caches.open(TF_CACHE);
  for (const k of await c.keys()) if (k.url.includes('/' + m.id + '/')) await c.delete(k);
}

// ---- worker plumbing ----
let worker: Worker | null = null;
const loaded: Record<AiJob, string> = { summary: '', vision: '' };
let seq = 0;
type Res = { text?: string; lines?: OcrLine[]; width?: number; height?: number };
const waiting = new Map<number, { ok: (v: Res) => void; err: (e: Error) => void }>();
let onProgress: ((loadedMB: number, totalMB: number) => void) | undefined;
const fileBytes = new Map<string, { loaded: number; total: number }>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/ai.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.type === 'progress') {
      fileBytes.set(m.file, { loaded: m.loaded ?? 0, total: m.total ?? 0 });
      let l = 0, t = 0;
      fileBytes.forEach((v) => { l += v.loaded; t += v.total; });
      onProgress?.(l / 1048576, t / 1048576);
      return;
    }
    const w = waiting.get(m.id);
    if (!w) return;
    waiting.delete(m.id);
    if (m.type === 'error') w.err(new Error(m.message)); else w.ok(m);
  };
  worker.onerror = (e) => { waiting.forEach((w) => w.err(new Error(e.message || 'AI worker failed'))); waiting.clear(); worker = null; loaded.summary = loaded.vision = ''; };
  return worker;
}

function call(msg: Record<string, unknown>): Promise<Res> {
  const id = ++seq;
  return new Promise((ok, err) => { waiting.set(id, { ok, err }); getWorker().postMessage({ ...msg, id }); });
}

/** Download (first time) and load a model. */
export async function loadAi(job: AiJob, progress?: (loadedMB: number, totalMB: number) => void) {
  if (DEMO) throw new Error('The preview cannot download AI models. They work in the installed app.'); // v0.9
  const m = aiModel(job);
  if (loaded[job] === m.id) return;
  const gpu = hasWebGpu();
  onProgress = progress; fileBytes.clear();
  try {
    await call({ type: 'load', job, model: m.id, device: gpu ? 'webgpu' : 'wasm', dtype: gpu ? m.dtypeGpu : m.dtypeCpu, ortBase: new URL('./ort-tf/', document.baseURI).href });
  } catch (e) {
    if (!gpu) throw e;
    // some phones report WebGPU but cannot run the model on it; fall back to the processor
    await call({ type: 'load', job, model: m.id, device: 'wasm', dtype: m.dtypeCpu, ortBase: new URL('./ort-tf/', document.baseURI).href });
  } finally {
    onProgress = undefined;
  }
  loaded[job] = m.id;
  localStorage.setItem(READY_KEY + m.id, '1');
}

export const SUMMARY_SYSTEM =
  'You summarise sales lead notes for a salesperson. Write 2 or 3 short sentences in plain English. ' +
  'Use only facts that are in the notes. Mention what the contact needs, any budget, timeline and the agreed next step. ' +
  'Do not add greetings, headings or advice.';

/** Write a summary with the local language model. The caller checks isAiReady('summary') first. */
export async function llmSummary(notes: string, facts: string): Promise<string> {
  await loadAi('summary');
  const prompt = (facts ? `Known details: ${facts}\n\n` : '') + `Notes:\n${notes.slice(0, 4000)}`;
  const r = await call({ type: 'summarize', prompt, system: SUMMARY_SYSTEM, maxTokens: 140 });
  return cleanLlm(r.text ?? '');
}

/** Tidy model output: drop a leading "Summary:" label, quotes and a cut-off last sentence. */
export function cleanLlm(t: string): string {
  let s = t.replace(/^\s*(summary|here is (a|the) summary)[^:\n]*:\s*/i, '').replace(/^["'“]|["'”]$/g, '').trim();
  const lastStop = Math.max(s.lastIndexOf('.'), s.lastIndexOf('!'), s.lastIndexOf('?'));
  if (lastStop > 40 && lastStop < s.length - 1) s = s.slice(0, lastStop + 1);
  return s;
}

/** Read a card photo with the smart scan model. */
export async function visionRead(image: Blob): Promise<{ lines: OcrLine[]; width: number; height: number }> {
  await loadAi('vision');
  const r = await call({ type: 'read', image });
  return { lines: r.lines ?? [], width: r.width ?? 0, height: r.height ?? 0 };
}

export const VISION_ENGINE = 'florence-2-base';
