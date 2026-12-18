// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * Model manager: downloads model files once and keeps them in Cache Storage for offline use.
 * Each file is looked up first at a self-hosted path inside the app (./models/..., filled by scripts/fetch-models.mjs),
 * then at the publisher's official URL. Nothing here is org-specific.
 */
import { DEMO } from '../demo/flag';

export const MODEL_CACHE = 'lead-app-models-v1';

export interface ModelFile { key: string; local: string; remote?: string; approxMB: number }
export interface ModelPack { id: string; label: string; purpose: string; files: ModelFile[]; profile: 'lite' | 'standard' | 'max' }

const ORT_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.24.3/dist/';
const PADDLE = 'https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/';

export const MODEL_PACKS: ModelPack[] = [
  {
    id: 'ocr',
    label: 'Card reader (PaddleOCR PP-OCRv5 mobile)',
    purpose: 'Reads printed text on business cards',
    profile: 'lite',
    files: [
      { key: 'det', local: 'models/PP-OCRv5_mobile_det_onnx_infer.tar', remote: PADDLE + 'PP-OCRv5_mobile_det_onnx_infer.tar', approxMB: 5 },
      { key: 'rec', local: 'models/PP-OCRv5_mobile_rec_onnx_infer.tar', remote: PADDLE + 'PP-OCRv5_mobile_rec_onnx_infer.tar', approxMB: 16 },
      // ONNX Runtime 1.24.3 (the version bundled inside the OCR library); copied to public/ort by scripts/copy-ort.mjs
      { key: 'ort-mjs', local: 'ort/ort-wasm-simd-threaded.jsep.mjs', remote: ORT_CDN + 'ort-wasm-simd-threaded.jsep.mjs', approxMB: 0.1 },
      { key: 'ort-wasm', local: 'ort/ort-wasm-simd-threaded.jsep.wasm', remote: ORT_CDN + 'ort-wasm-simd-threaded.jsep.wasm', approxMB: 24 }
    ]
  }
];

const abs = (p: string) => new URL(p, document.baseURI).href;

export function packSizeMB(p: ModelPack) {
  return Math.round(p.files.reduce((s, f) => s + f.approxMB, 0));
}

export async function isPackReady(id: string): Promise<boolean> {
  if (DEMO) return true; // v0.9: the preview acts as if the card reader is downloaded
  const p = MODEL_PACKS.find((m) => m.id === id);
  if (!p || !('caches' in self)) return false;
  const c = await caches.open(MODEL_CACHE);
  for (const f of p.files) if (!(await c.match(abs(f.local)))) return false;
  return true;
}

async function fetchWithProgress(url: string, onBytes: (n: number) => void): Promise<Response | null> {
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok || !r.body) return null;
    if ((r.headers.get('content-type') || '').includes('text/html')) return null; // SPA fallback, not a model
    const reader = r.body.getReader();
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      onBytes(value.byteLength);
    }
    const type = r.headers.get('content-type') || 'application/octet-stream';
    return new Response(new Blob(chunks as BlobPart[], { type }), { headers: { 'content-type': type } });
  } catch {
    return null;
  }
}

/** Download a pack into Cache Storage. Resumes per file (files already cached are skipped). */
export async function downloadPack(id: string, onProgress?: (doneMB: number, totalMB: number, file: string) => void): Promise<void> {
  if (DEMO) return; // v0.9: preview build, nothing to download
  const p = MODEL_PACKS.find((m) => m.id === id);
  if (!p) throw new Error('Unknown model ' + id);
  const c = await caches.open(MODEL_CACHE);
  const total = packSizeMB(p);
  let done = 0;
  for (const f of p.files) {
    const key = abs(f.local);
    if (await c.match(key)) { done += f.approxMB * 1048576; onProgress?.(done / 1048576, total, f.key); continue; }
    const tick = (n: number) => { done += n; onProgress?.(done / 1048576, total, f.key); };
    let res = await fetchWithProgress(key, tick);
    if (!res && f.remote) res = await fetchWithProgress(f.remote, tick);
    if (!res) throw new Error(`Could not download ${f.local}. Connect to the internet once, or self-host the file (see README).`);
    await c.put(key, res);
  }
  try { await navigator.storage?.persist?.(); } catch { /* ignore */ }
}

export async function deletePack(id: string) {
  if (DEMO) return; // v0.9: preview build
  const p = MODEL_PACKS.find((m) => m.id === id);
  if (!p) return;
  const c = await caches.open(MODEL_CACHE);
  for (const f of p.files) await c.delete(abs(f.local));
}

/** Object URL for a cached model file (works with or without the service worker). */
export async function cachedFileUrl(packId: string, key: string): Promise<string> {
  const p = MODEL_PACKS.find((m) => m.id === packId)!;
  const f = p.files.find((x) => x.key === key)!;
  const r = await (await caches.open(MODEL_CACHE)).match(abs(f.local));
  if (!r) throw new Error('Model not downloaded: ' + f.local);
  return URL.createObjectURL(await r.blob());
}

export async function storageEstimate(): Promise<{ usedMB: number; quotaMB: number } | null> {
  // v0.9 fix: some pages (an embedded preview, private browsing) refuse the size check; show no figure then
  // v0.9: const e = await navigator.storage?.estimate?.();
  let e: StorageEstimate | undefined;
  try { e = await navigator.storage?.estimate?.(); } catch { return null; }
  return e ? { usedMB: Math.round((e.usage ?? 0) / 1048576), quotaMB: Math.round((e.quota ?? 0) / 1048576) } : null;
}
