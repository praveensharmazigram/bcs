// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import type { Col, Row } from './columns';

export function csvEscape(v: string): string {
  const s = v ?? '';
  // guard against spreadsheet formula injection from scanned text
  const safe = /^[=+\-@\t\r]/.test(s) && !/^\+\d/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) || safe !== s ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** UTF-8 CSV with BOM so Excel opens Indian/accented names correctly. */
export function toCsv(cols: Col[], rows: Row[]): string {
  const lines = [cols.map((c) => csvEscape(c.header)).join(',')];
  for (const r of rows) lines.push(cols.map((c) => csvEscape(c.get(r))).join(','));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
