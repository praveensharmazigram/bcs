// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * Difference hash on a 9x8 grayscale grid -> 64-bit hex string.
 * Same card photographed twice gives a small Hamming distance (<= 6 of 64 bits).
 */
export function dHashFromGray(gray: ArrayLike<number>, w = 9, h = 8): string {
  let bits = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w - 1; x++) bits += gray[y * w + x] > gray[y * w + x + 1] ? '1' : '0';
  let hex = '';
  for (let i = 0; i < bits.length; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

export function hamming(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d;
}
