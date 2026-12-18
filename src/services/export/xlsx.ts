// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { APP_VERSION, APP_COPYRIGHT } from '../../version';
import type { Col, Row } from './columns';
import type { DuplicateLog, Picklist } from '../../db/types';

const QUALITY_FILL: Record<string, string> = { hot: 'FFFECACA', warm: 'FFFEF3C7', cold: 'FFDBEAFE' };

/** Formatted workbook: Leads, Notes, Duplicates, Fields. Returns an ArrayBuffer. */
export async function toXlsx(
  cols: Col[], rows: Row[], opts: { picklists: Picklist[]; dupLog: DuplicateLog[]; orgName?: string }
): Promise<ArrayBuffer> {
  const mod: any = await import('exceljs');
  const ExcelJS = mod.default ?? mod;
  const wb = new ExcelJS.Workbook();
  // v0.5: wb.creator = opts.orgName || 'Offline Lead Capture';
  wb.creator = opts.orgName || 'Business Card Scanner (BCS)';
  // v0.14: the app and its author in the file's properties
  wb.company = opts.orgName || '';
  wb.description = `Made with Business Card Scanner (BCS) v${APP_VERSION} · ${APP_COPYRIGHT}`;
  wb.created = new Date();

  const ws = wb.addWorksheet('Leads', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 16 }));
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
  header.alignment = { vertical: 'middle' };
  header.height = 22;

  rows.forEach((r) => {
    const row = ws.addRow(Object.fromEntries(cols.map((c) => [c.key, c.get(r)])));
    cols.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      const v = String(cell.value ?? '');
      cell.numFmt = '@'; // keep phones / IDs as text
      cell.alignment = { vertical: 'top', wrapText: (c.width ?? 16) >= 40 };
      if (v && c.kind === 'link') cell.value = { text: v, hyperlink: v };
      if (v && c.kind === 'mail') cell.value = { text: v, hyperlink: 'mailto:' + v };
      if ((c.kind === 'link' || c.kind === 'mail') && v) cell.font = { color: { argb: 'FF2563EB' }, underline: true };
      if (c.key === 'leadQuality' && QUALITY_FILL[v.toLowerCase()]) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: QUALITY_FILL[v.toLowerCase()] } };
      }
    });
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: Math.max(1, cols.length) } };

  // dropdown validation for picklist columns
  cols.forEach((c, i) => {
    const pl = opts.picklists.find((p) => p.key === c.key);
    if (!pl || !pl.values.length) return;
    const list = `"${pl.values.join(',').replace(/"/g, '')}"`;
    if (list.length > 255) return; // Excel limit for inline lists
    for (let r = 2; r <= Math.max(2, rows.length + 1); r++) {
      ws.getCell(r, i + 1).dataValidation = { type: 'list', allowBlank: true, formulae: [list] };
    }
  });

  const notes = wb.addWorksheet('Notes', { views: [{ state: 'frozen', ySplit: 1 }] });
  notes.columns = [
    { header: 'Lead ID', key: 'leadId', width: 24 }, { header: 'Type', key: 'kind', width: 14 },
    { header: 'Note', key: 'text', width: 80 }, { header: 'Created At', key: 'at', width: 20 }, { header: 'By', key: 'by', width: 16 }
  ];
  notes.getRow(1).font = { bold: true };
  rows.forEach((r) => r.notes.forEach((n) => notes.addRow({ leadId: n.leadId, kind: n.kind, text: n.text, at: new Date(n.createdAt).toISOString().slice(0, 19).replace('T', ' '), by: n.createdBy })));

  const dup = wb.addWorksheet('Duplicates');
  dup.columns = [
    { header: 'Lead A', key: 'a', width: 24 }, { header: 'Lead B', key: 'b', width: 24 }, { header: 'Match', key: 't', width: 10 },
    { header: 'Score', key: 's', width: 8 }, { header: 'Action', key: 'act', width: 12 }, { header: 'By', key: 'by', width: 16 }, { header: 'At', key: 'at', width: 20 }
  ];
  dup.getRow(1).font = { bold: true };
  opts.dupLog.forEach((x) => dup.addRow({ a: x.leadIdA, b: x.leadIdB, t: x.matchType, s: Math.round(x.score * 100) / 100, act: x.action, by: x.by, at: new Date(x.at).toISOString().slice(0, 19).replace('T', ' ') }));

  const f = wb.addWorksheet('Fields');
  f.columns = [{ header: 'Column', key: 'h', width: 24 }, { header: 'Key', key: 'k', width: 24 }];
  f.getRow(1).font = { bold: true };
  cols.forEach((c) => f.addRow({ h: c.header, k: c.key }));

  return wb.xlsx.writeBuffer();
}
