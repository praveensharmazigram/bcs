// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.30: clean-up of blurry and dark photos before reading them again (made-up pixels)
import { describe, it, expect } from 'vitest';
import { cleanGray } from '../src/utils/cleanPhoto';

/** a w x h grey picture: background b, a dark bar of value t in the middle rows */
function card(w: number, h: number, b: number, t: number) {
  const g = new Float32Array(w * h).fill(b);
  for (let y = Math.floor(h * 0.4); y < Math.floor(h * 0.6); y++) for (let x = 4; x < w - 4; x++) g[y * w + x] = t;
  return g;
}

describe('cleanGray', () => {
  it('stretches a dim photo to full contrast and lifts it', () => {
    const w = 60, h = 40;
    const out = cleanGray(card(w, h, 70, 30), w, h); // dark paper, darker text: low contrast
    const bg = out[2 * w + 30], ink = out[20 * w + 30];
    expect(bg).toBeGreaterThan(200);
    expect(ink).toBeLessThan(40);
  });

  it('makes a soft edge steeper', () => {
    const w = 40, h = 10;
    const g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = 40 + (200 * Math.min(1, Math.max(0, (x - 15) / 10))); // ramp 40 -> 240
    const out = cleanGray(g, w, h);
    const step = (a: Float32Array, x: number) => a[5 * w + x + 1] - a[5 * w + x];
    expect(step(out, 19)).toBeGreaterThan(step(g, 19));
  });

  it('keeps every value between 0 and 255 and the size the same', () => {
    const w = 30, h = 20;
    const out = cleanGray(card(w, h, 240, 10), w, h);
    expect(out.length).toBe(w * h);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...out)).toBeLessThanOrEqual(255);
  });
});
