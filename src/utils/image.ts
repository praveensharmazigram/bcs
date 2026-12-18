// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { dHashFromGray } from './dhash';

/** Browser image helpers (canvas based). */
export async function loadBitmap(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: 'from-image' } as ImageBitmapOptions);
}

function canvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

async function toBlob(c: HTMLCanvasElement | OffscreenCanvas, type = 'image/jpeg', q = 0.86): Promise<Blob> {
  if ('convertToBlob' in c) return c.convertToBlob({ type, quality: q });
  return new Promise((res) => (c as HTMLCanvasElement).toBlob((b) => res(b!), type, q));
}

/** Downscale so the long side is at most maxSide; also bakes EXIF rotation into the pixels. */
export async function downscale(blob: Blob, maxSide = 1800): Promise<{ blob: Blob; width: number; height: number }> {
  const bmp = await loadBitmap(blob);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = canvas(w, h);
  (c.getContext('2d') as CanvasRenderingContext2D).drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return { blob: await toBlob(c), width: w, height: h };
}

export async function cropBlob(blob: Blob, r: { x: number; y: number; w: number; h: number }): Promise<Blob> {
  const bmp = await loadBitmap(blob);
  const c = canvas(Math.round(r.w), Math.round(r.h));
  (c.getContext('2d') as CanvasRenderingContext2D).drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, Math.round(r.w), Math.round(r.h));
  bmp.close();
  return toBlob(c);
}

/** v0.15: turns a photo by 90, 180 or 270 degrees (clockwise), for cards shot sideways or upside down */
export async function rotateBlob(blob: Blob, deg: 90 | 180 | 270): Promise<{ blob: Blob; width: number; height: number }> {
  const bmp = await loadBitmap(blob);
  const side = deg !== 180;
  const w = side ? bmp.height : bmp.width, h = side ? bmp.width : bmp.height;
  const c = canvas(w, h);
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.translate(w / 2, h / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  bmp.close();
  return { blob: await toBlob(c), width: w, height: h };
}

/** v0.17: a centred square cut of a photo, shrunk to size x size, as a JPEG data URL (for the profile photo) */
export async function squarePhoto(blob: Blob, size = 256): Promise<string> {
  const bmp = await loadBitmap(blob);
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close?.();
  return c.toDataURL('image/jpeg', 0.85);
}

export async function thumbnail(blob: Blob, maxSide = 360): Promise<Blob> {
  return (await downscale(blob, maxSide)).blob;
}

export async function dHashBlob(blob: Blob): Promise<string> {
  const bmp = await loadBitmap(blob);
  const c = canvas(9, 8);
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.drawImage(bmp, 0, 0, 9, 8);
  bmp.close();
  const d = ctx.getImageData(0, 0, 9, 8).data;
  const gray: number[] = [];
  for (let i = 0; i < d.length; i += 4) gray.push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
  return dHashFromGray(gray);
}

/** Small grayscale frame for motion / sharpness checks during auto-capture. */
export function grayFrame(src: CanvasImageSource, w: number, h: number, ctx: CanvasRenderingContext2D): Float32Array {
  ctx.drawImage(src, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return g;
}

export function meanAbsDiff(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}

/** Variance of the Laplacian: higher = sharper. */
export function sharpness(g: Float32Array, w: number, h: number): number {
  let sum = 0, sum2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
    sum += v; sum2 += v * v; n++;
  }
  const m = sum / n;
  return sum2 / n - m * m;
}

/**
 * v0.15: quick check of a card photo before it is read: blurry, too dark, or washed out by glare.
 * Same sharpness measure as the auto-capture, on a 320x200 frame (fine enough to see blurred text;
 * measured: sharp card text ~4000, slightly soft ~500, unreadable ~50 and below).
 */
export async function photoProblems(blob: Blob): Promise<string[]> {
  try {
    const bmp = await createImageBitmap(blob);
    const W = 320, H = 200;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = grayFrame(bmp, W, H, c.getContext('2d', { willReadFrequently: true })!);
    bmp.close?.();
    let sum = 0, hot = 0;
    for (const v of g) { sum += v; if (v >= 253) hot++; } // hot = blown out, not just a white card
    const mean = sum / g.length;
    const out: string[] = [];
    if (sharpness(g, W, H) < 120) out.push('The photo looks blurry. Hold the phone steady, a little farther away.');
    if (mean < 55) out.push('The photo is too dark. Use more light or the torch.');
    else if (hot / g.length > 0.6) out.push('Glare or too bright. Tilt the card away from the light.');
    return out;
  } catch { return []; }
}
