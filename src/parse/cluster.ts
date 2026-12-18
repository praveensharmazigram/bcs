// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import type { OcrLine } from './types';

export interface Region { x: number; y: number; w: number; h: number; lines: OcrLine[] }

/**
 * Group text lines into separate cards for batch photos (many cards in one picture).
 * Two lines join the same card when the gap between their boxes is small relative to the text height.
 * Cards on a table always have a clear gap between them, so this works without edge detection.
 */
export function clusterLines(lines: OcrLine[], opts: { gapX?: number; gapY?: number; minLines?: number } = {}): Region[] {
  if (!lines.length) return [];
  const hs = lines.map((l) => l.h).sort((a, b) => a - b);
  const med = hs[Math.floor(hs.length / 2)] || 10;
  const gx = (opts.gapX ?? 2.2) * med;
  const gy = (opts.gapY ?? 1.6) * med;
  const parent = lines.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const near = (a: OcrLine, b: OcrLine) => {
    const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
    const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
    return dx <= gx && dy <= gy;
  };
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) if (near(lines[i], lines[j])) parent[find(i)] = find(j);
  const groups = new Map<number, OcrLine[]>();
  lines.forEach((l, i) => { const r = find(i); groups.set(r, [...(groups.get(r) ?? []), l]); });
  const regions: Region[] = [...groups.values()]
    .filter((g) => g.length >= (opts.minLines ?? 2))
    .map((g) => {
      const x = Math.min(...g.map((l) => l.x)), y = Math.min(...g.map((l) => l.y));
      return { x, y, w: Math.max(...g.map((l) => l.x + l.w)) - x, h: Math.max(...g.map((l) => l.y + l.h)) - y, lines: g };
    });
  // reading order: rows top to bottom, then left to right
  return regions.sort((a, b) => (Math.abs(a.y - b.y) < Math.min(a.h, b.h) / 2 ? a.x - b.x : a.y - b.y));
}

/** Expand a region by a margin (fraction of its size), clamped to the image. */
export function padRegion(r: { x: number; y: number; w: number; h: number }, W: number, H: number, frac = 0.12) {
  const px = r.w * frac, py = r.h * frac + 4;
  const x = Math.max(0, r.x - px), y = Math.max(0, r.y - py);
  return { x, y, w: Math.min(W, r.x + r.w + px) - x, h: Math.min(H, r.y + r.h + py) - y };
}
