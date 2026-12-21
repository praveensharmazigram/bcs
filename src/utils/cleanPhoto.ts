// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.30: a cleaned grey copy of a blurry or dark card photo, only for reading it again (the saved photo stays as it was).
 * Three plain steps, in JavaScript so they work the same in every phone browser:
 * 1. stretch the light range (darkest 1% to black, lightest 1% to white): fixes dim and washed-out photos,
 * 2. lift the dark tones when the photo is dark overall,
 * 3. sharpen (unsharp mask): soft letter edges are made crisper.
 * The copy keeps the photo's size, so text positions match the original.
 */

/** the steps on grey pixel values (0..255), w x h; exported for tests */
export function cleanGray(g: Float32Array, w: number, h: number): Float32Array {
  // 1. light range from the histogram
  const hist = new Uint32Array(256);
  for (const v of g) hist[Math.max(0, Math.min(255, v | 0))]++;
  const cut = g.length * 0.01;
  let lo = 0, hi = 255, acc = 0;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > cut) { lo = i; break; } }
  acc = 0;
  for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > cut) { hi = i; break; } }
  const span = Math.max(24, hi - lo); // a nearly flat photo is not blown up into noise
  let sum = 0;
  const out = new Float32Array(g.length);
  for (let i = 0; i < g.length; i++) { const v = Math.max(0, Math.min(255, ((g[i] - lo) * 255) / span)); out[i] = v; sum += v; }
  // 2. dark overall: lift the dark tones (gamma below 1)
  const mean = sum / g.length;
  if (mean < 110) {
    const gamma = mean < 60 ? 0.55 : 0.75;
    for (let i = 0; i < out.length; i++) out[i] = 255 * Math.pow(out[i] / 255, gamma);
  }
  // 3. unsharp mask: out + amount * (out - blurred), with a box blur of radius 2 (two passes, rows then columns)
  const r = 2, amount = 1.2;
  const tmp = new Float32Array(out.length), blur = new Float32Array(out.length);
  for (let y = 0; y < h; y++) {
    let s = 0;
    const row = y * w;
    for (let x = -r; x <= r; x++) s += out[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = s / (2 * r + 1);
      s += out[row + Math.min(w - 1, x + r + 1)] - out[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      blur[y * w + x] = s / (2 * r + 1);
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, out[i] + amount * (out[i] - blur[i])));
  return out;
}

/** the cleaned grey copy of a photo, as a JPEG of the same size */
export async function cleanPhoto(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const w = bmp.width, h = bmp.height;
  const c: OffscreenCanvas | HTMLCanvasElement = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const out = cleanGray(g, w, h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { d[i] = d[i + 1] = d[i + 2] = out[j]; d[i + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  if ('convertToBlob' in c) return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  return new Promise((res) => (c as HTMLCanvasElement).toBlob((b) => res(b!), 'image/jpeg', 0.9));
}
