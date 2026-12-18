// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// Time-ordered unique id (UUID v7 style) without external deps.
export function uid(): string {
  const ts = Date.now().toString(16).padStart(12, '0');
  const rnd = crypto.getRandomValues(new Uint8Array(10));
  const hex = [...rnd].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${ts.slice(0, 8)}-${ts.slice(8, 12)}-7${hex.slice(0, 3)}-${((parseInt(hex[3], 16) & 3) | 8).toString(16)}${hex.slice(4, 7)}-${hex.slice(7, 19)}`;
}

const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0, 1 to avoid misreading
export function randomCode(len = 4): string {
  const r = crypto.getRandomValues(new Uint8Array(len));
  return [...r].map((b) => B32[b % B32.length]).join('');
}
