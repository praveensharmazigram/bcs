// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * Offline speech-to-text (Whisper). The model is downloaded once from Hugging Face by Transformers.js and kept in
 * the browser cache ("transformers-cache"); after that, transcription needs no network.
 */
import { DEMO } from '../demo/flag';
import { toRoman, detectLanguage } from '../utils/hinglish';

export interface SpeechModel { id: string; label: string; approxMB: number; profile: 'lite' | 'standard' | 'max' }

/** Multilingual models, so English, Hindi and mixed Hinglish all work (default chosen in v0.2, decision 3). */
export const SPEECH_MODELS: SpeechModel[] = [
  { id: 'onnx-community/whisper-tiny', label: 'Voice notes, fast (Whisper tiny)', approxMB: 45, profile: 'lite' },
  { id: 'onnx-community/whisper-base', label: 'Voice notes, better (Whisper base)', approxMB: 80, profile: 'standard' },
  { id: 'onnx-community/whisper-small', label: 'Voice notes, best (Whisper small)', approxMB: 250, profile: 'max' }
];
const TF_CACHE = 'transformers-cache';
const READY_KEY = 'speech-ready:';

export function speechModelFor(profile: 'lite' | 'standard' | 'max'): SpeechModel {
  return SPEECH_MODELS.find((m) => m.profile === profile) ?? SPEECH_MODELS[0];
}

export async function isSpeechReady(modelId: string): Promise<boolean> {
  if (DEMO) return true; // v0.9: preview build
  if (typeof localStorage === 'undefined' || typeof caches === 'undefined' || localStorage.getItem(READY_KEY + modelId) !== '1') return false;
  const keys = await (await caches.open(TF_CACHE)).keys();
  return keys.some((k) => k.url.includes('/' + modelId + '/') && /decoder/.test(k.url));
}

export async function removeSpeechModel(modelId: string) {
  if (DEMO) return; // v0.9: preview build
  localStorage.removeItem(READY_KEY + modelId);
  const c = await caches.open(TF_CACHE);
  for (const k of await c.keys()) if (k.url.includes('/' + modelId + '/')) await c.delete(k);
}

// ---- worker plumbing ----
let worker: Worker | null = null;
let loaded = '';
let seq = 0;
const waiting = new Map<number, { ok: (v: { text: string }) => void; err: (e: Error) => void }>();
let onProgress: ((loadedMB: number, totalMB: number) => void) | undefined;
const fileBytes = new Map<string, { loaded: number; total: number }>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/whisper.worker.ts', import.meta.url), { type: 'module' });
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
    if (m.type === 'error') w.err(new Error(m.message)); else w.ok({ text: m.text ?? '' });
  };
  worker.onerror = (e) => { waiting.forEach((w) => w.err(new Error(e.message || 'Speech worker failed'))); waiting.clear(); worker = null; loaded = ''; };
  return worker;
}

function call(msg: Record<string, unknown>, transfer: Transferable[] = []): Promise<{ text: string }> {
  const id = ++seq;
  return new Promise((ok, err) => { waiting.set(id, { ok, err }); getWorker().postMessage({ ...msg, id }, transfer); });
}

/** Download (first time) and load a speech model. */
export async function loadSpeech(modelId: string, progress?: (loadedMB: number, totalMB: number) => void) {
  if (DEMO) return; // v0.9: preview build
  if (loaded === modelId) return;
  onProgress = progress; fileBytes.clear();
  await call({ type: 'load', model: modelId, ortBase: new URL('./ort-tf/', document.baseURI).href });
  loaded = modelId;
  onProgress = undefined;
  localStorage.setItem(READY_KEY + modelId, '1');
}

/** Turn a recorded voice note into 16 kHz mono samples, the format Whisper expects. */
export async function decodeTo16kMono(blob: Blob): Promise<Float32Array> {
  const buf = await blob.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const audio = await ctx.decodeAudioData(buf.slice(0));
  await ctx.close();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * 16000)), 16000);
  const src = off.createBufferSource();
  src.buffer = audio;
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}

/** Transcribe a voice note. language: 'auto' | 'en' | 'hi' | ... | 'translate' (any language to English). */
export async function transcribe(blob: Blob, modelId: string, language = 'auto'): Promise<{ text: string; language?: string }> {
  if (DEMO) return (await import('../demo/fake')).demoTranscribe(); // v0.9: preview build gives a sample transcript
  await loadSpeech(modelId);
  const audio = await decodeTo16kMono(blob);
  const task = language === 'translate' ? 'translate' : 'transcribe';
  // v0.14: const lang = language === 'auto' || language === 'translate' ? undefined : language;
  // v0.15: Hinglish is heard as Hindi, then written in Roman letters
  const lang = language === 'auto' || language === 'translate' ? undefined : language === 'hinglish' ? 'hi' : language;
  const r = await call({ type: 'transcribe', audio, language: lang, task }, [audio.buffer]);
  // v0.14: return { text: r.text, language: language === 'translate' ? 'en' : lang };
  if (language === 'hinglish') return { text: toRoman(r.text), language: 'hinglish' };
  return { text: r.text, language: language === 'translate' ? 'en' : detectLanguage(r.text) };
}
