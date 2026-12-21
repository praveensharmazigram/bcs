// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
// v0.6: import { exportCsv, exportXlsx, exportZip, shareOrDownload } from '../../services/export';
// v0.14: import { exportCsv, exportXlsx, exportZip, exportZohoCsv, shareOrDownload } from '../../services/export';
// v0.15: import { exportCsv, exportXlsx, exportZip, exportZohoCsv, exportZohoAttachments, shareOrDownload } from '../../services/export';
// v0.25: import { exportCsv, exportXlsx, exportZip, exportZohoCsv, exportZohoAttachments, exportSummaryXlsx, exportVcf, leadsSummary, summaryText, shareOrDownload } from '../../services/export';
import { exportCsv, exportXlsx, exportZip, exportZohoCsv, exportZohoAttachments, exportSummaryXlsx, exportSummaryPng, exportCardPhotos, exportVcf, leadsSummary, summaryText, shareOrDownload } from '../../services/export';
import { BUILTIN_COLS } from '../../services/export/columns';
import { saveSettings, DEFAULT_EXPORT_COLUMNS } from '../../services/settings';
import { go } from '../router';

export default function ExportScreen() {
  const settings = useLiveQuery(() => db.settings.get('settings'));
  const events = useLiveQuery(async () => [...new Set((await db.leads.where('deleted').equals(0).toArray()).map((l) => l.eventName).filter(Boolean))] as string[], [], []);
  const [event, setEvent] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [voice, setVoice] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  if (!settings) return null;
  const cols = settings.exportColumns;

  async function pick() {
    const all = await db.leads.where('deleted').equals(0).toArray();
    const f = from ? new Date(from).getTime() : 0;
    const t = to ? new Date(to).getTime() + 86_400_000 : Infinity;
    return all.filter((l) => (!event || l.eventName === event) && l.createdAt >= f && l.createdAt < t).sort((a, b) => a.createdAt - b.createdAt);
  }
  // v0.6: async function run(kind: 'csv' | 'xlsx' | 'zip') {
  // v0.14: async function run(kind: 'csv' | 'xlsx' | 'zip' | 'zoho') {
  // v0.15: async function run(kind: 'csv' | 'xlsx' | 'zip' | 'zoho' | 'zatt') {
  // v0.25: async function run(kind: 'csv' | 'xlsx' | 'zip' | 'zoho' | 'zatt' | 'sum' | 'vcf') { // v0.23: summary and contacts
  async function run(kind: 'csv' | 'xlsx' | 'zip' | 'zoho' | 'zatt' | 'sum' | 'vcf' | 'png' | 'photos') { // v0.26: summary picture, card photos
    setBusy(kind); setMsg('');
    try {
      const leads = await pick();
      if (!leads.length) { setMsg('No leads match these filters.'); return; }
      // v0.6: const f = kind === 'csv' ? await exportCsv(leads) : kind === 'xlsx' ? await exportXlsx(leads) : await exportZip(leads, { includeVoice: voice });
      // v0.14: const f = kind === 'csv' ? await exportCsv(leads) : kind === 'xlsx' ? await exportXlsx(leads) : kind === 'zoho' ? await exportZohoCsv(leads) : await exportZip(leads, { includeVoice: voice });
      // v0.15: const f = kind === 'csv' ? ... : await exportZip(leads, { includeVoice: voice });
      const f = kind === 'csv' ? await exportCsv(leads) : kind === 'xlsx' ? await exportXlsx(leads) : kind === 'zoho' ? await exportZohoCsv(leads) : kind === 'zatt' ? await exportZohoAttachments(leads)
        : kind === 'sum' ? await exportSummaryXlsx(leads, scope()) : kind === 'vcf' ? await exportVcf(leads)
        : kind === 'png' ? await exportSummaryPng(leads, scope()) : kind === 'photos' ? await exportCardPhotos(leads) : await exportZip(leads, { includeVoice: voice });
      if ('count' in f && kind === 'photos' && !f.count) { setMsg('These leads have no card photos.'); return; } // v0.26
      await shareOrDownload(f.name, f.blob);
      setMsg(`Exported ${leads.length} leads as ${f.name}`);
    } catch (e) { setMsg('Export failed: ' + (e as Error).message); } finally { setBusy(''); }
  }
  // v0.23: what the filters picked, written at the top of the summary
  const scope = () => [event || 'All events', from || to ? `${from || '…'} to ${to || '…'}` : 'all dates'].join(' · ');
  async function copySummary() {
    setBusy('copy'); setMsg('');
    try {
      const leads = await pick();
      if (!leads.length) { setMsg('No leads match these filters.'); return; }
      await navigator.clipboard.writeText(summaryText(await leadsSummary(leads, scope())));
      setMsg(`Summary of ${leads.length} leads copied. Paste it into a chat or email.`);
    } catch (e) { setMsg('Could not copy: ' + (e as Error).message); } finally { setBusy(''); }
  }
  const move = (i: number, d: number) => {
    const c = [...cols]; const j = i + d; if (j < 0 || j >= c.length) return;
    [c[i], c[j]] = [c[j], c[i]]; saveSettings({ exportColumns: c });
  };
  const toggle = (k: string) => saveSettings({ exportColumns: cols.includes(k) ? cols.filter((x) => x !== k) : [...cols, k] });
  const label = (k: string) => (k === '*custom' ? 'All custom fields' : BUILTIN_COLS[k]?.header ?? k);

  return (
    <div className="screen">
      {/* v0.10: <button className="link" onClick={() => go('more')}>‹ More</button> */}
      <button className="link back" onClick={() => go('more')}>‹ Menu</button>
      <h1>Export</h1>
      <div className="grid2">
        <label className="field"><span>Event</span><select value={event} onChange={(e) => setEvent(e.target.value)}><option value="">All events</option>{events.map((e) => <option key={e}>{e}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> Voice files in ZIP</label>
        <label className="field"><span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span>To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <div className="actions">
        <button className="btn" disabled={!!busy} onClick={() => run('csv')}>{busy === 'csv' ? 'Working…' : 'CSV'}</button>
        <button className="btn" disabled={!!busy} onClick={() => run('xlsx')}>{busy === 'xlsx' ? 'Working…' : 'Excel'}</button>
        <button className="btn primary" disabled={!!busy} onClick={() => run('zip')}>{busy === 'zip' ? 'Working…' : 'ZIP with cards'}</button>
      </div>
      {msg && <p className="muted">{msg}</p>}
      {/* v0.23: Card Scanner's summary and contacts file */}
      <div className="panel">
        <b>Summary and contacts</b>
        <p className="muted small">The summary counts leads, unique contacts, companies, emails and phones, and splits them by quality, type, event, source, person and country. It is also a sheet in the Excel file and in the ZIP. The contacts file (.vcf) opens in the phone's Contacts, Outlook or Gmail. The summary picture is for a chat or email; Card photos (ZIP) holds every card photo with a list of whose it is.</p>
        <div className="actions">
          <button className="btn" disabled={!!busy} onClick={() => run('sum')}>{busy === 'sum' ? 'Working…' : 'Summary (Excel)'}</button>
          <button className="btn" disabled={!!busy} onClick={() => void copySummary()}>{busy === 'copy' ? 'Working…' : 'Copy summary'}</button>
          <button className="btn" disabled={!!busy} onClick={() => run('vcf')}>{busy === 'vcf' ? 'Working…' : 'Contacts (.vcf)'}</button>
          {/* v0.26: the summary as a picture, and every card photo in one ZIP (Card Scanner) */}
          <button className="btn" disabled={!!busy} onClick={() => run('png')}>{busy === 'png' ? 'Working…' : 'Summary picture'}</button>
          <button className="btn" disabled={!!busy} onClick={() => run('photos')}>{busy === 'photos' ? 'Working…' : 'Card photos (ZIP)'}</button>
        </div>
      </div>
      <div className="panel">
        <b>Zoho CRM</b>
        {/* v0.14: <p className="muted small">A CSV whose column names match the Zoho CRM Leads module, for Leads &gt; Import. Notes and the summary go into Description; Lead ID, Lead Quality and your custom fields follow at the end to map or skip. It uses the filters above, not the column list below.</p> */}
        <p className="muted small">A CSV laid out like the Card Scanner Zoho template: Record Id (the lead ID), Lead Name, Created Time, Quality, Type of Association, Event Name, Personal LinkedIn, Note and Description, then your custom fields. Dropdown values go out as typed. It uses the filters above, not the column list below.</p>
        <button className="btn" disabled={!!busy} onClick={() => run('zoho')}>{busy === 'zoho' ? 'Working…' : 'Zoho CRM Leads CSV'}</button>
        {/* v0.15: optional, for moving the card photos into Zoho with the leads */}
        <p className="muted small">Optional: the card photos for a Zoho data migration. Each photo is linked to its lead by Record Id.</p>
        <button className="btn" disabled={!!busy} onClick={() => run('zatt')}>{busy === 'zatt' ? 'Working…' : 'Zoho attachments ZIP'}</button>
      </div>
      <h2>Columns</h2>
      <p className="muted small">Ticked columns export in this order.</p>
      <div className="list">
        {cols.map((k, i) => (
          <div key={k} className="colrow">
            <input type="checkbox" checked onChange={() => toggle(k)} /> <span>{label(k)}</span>
            <button className="btn sm" onClick={() => move(i, -1)}>↑</button>
            <button className="btn sm" onClick={() => move(i, 1)}>↓</button>
          </div>
        ))}
        {[...Object.keys(BUILTIN_COLS), '*custom'].filter((k) => !cols.includes(k)).map((k) => (
          <div key={k} className="colrow off"><input type="checkbox" checked={false} onChange={() => toggle(k)} /> <span>{label(k)}</span></div>
        ))}
      </div>
      <button className="link" onClick={() => saveSettings({ exportColumns: DEFAULT_EXPORT_COLUMNS })}>Reset to default columns</button>
    </div>
  );
}
