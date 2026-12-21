// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14 Reports: a dashboard of what was captured, with filters (period, event, teammate), key numbers,
 * charts (leads per day; by quality, opportunity type, teammate, event or source, status), gaps to fill,
 * duplicates, follow-ups found in notes, and export of the report or the filtered leads.
 * Each chart is one series, in the theme's accent colour; hover or long-press a bar for its exact value,
 * or switch to the table view.
 */
// v0.14: import { useEffect, useMemo, useState } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ShareImage } from '../components/ShareImage';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import type { Lead } from '../../db/types';
import { go } from '../router';
// v0.14: import { exportCsv, exportXlsx } from '../../services/export';
// v0.25: import { exportCsv, exportXlsx, exportSummaryXlsx, exportVcf, leadsSummary, summaryText } from '../../services/export'; // v0.23
import { exportCsv, exportXlsx, exportSummaryXlsx, exportSummaryPng, exportVcf, leadsSummary, summaryText } from '../../services/export'; // v0.26
import { downloadBlob, shareOrDownload } from '../../services/share'; // v0.26: shareOrDownload
import { followUps, type FollowUpDue } from '../../services/alerts';
import { FIELD_LABELS } from '../../services/missing';
import { csvEscape } from '../../services/export/csv';
import { toast } from '../toast';
import { teamStats, teamCsvRows, type TeamRow } from '../../services/teamReport'; // v0.22
import { ago } from '../components/Avatar'; // v0.22

type Period = '7' | '30' | '90' | 'all';
interface Bar { label: string; n: number; to?: string }
const DAY = 86400000;
const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const who = (s?: string) => (s || 'unknown').replace(/\s*\(.*\)$/, '');

function count(leads: Lead[], key: (l: Lead) => string | undefined, empty = 'Not set'): Bar[] {
  const m = new Map<string, number>();
  for (const l of leads) { const k = key(l)?.trim() || empty; m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n);
}

/** Horizontal bars: one series, value labels in text colour, a title on each bar for the exact value. */
function HBars({ title, bars, total, table, onPick }: { title: string; bars: Bar[]; total: number; table: boolean; onPick?: (b: Bar) => void }) {
  const shown = bars.length > 8 ? [...bars.slice(0, 7), { label: `Other (${bars.length - 7})`, n: bars.slice(7).reduce((a, b) => a + b.n, 0) }] : bars;
  const max = Math.max(1, ...shown.map((b) => b.n));
  const ref = useRef<HTMLElement>(null); // v0.15: share this chart as a picture
  return (
    <section ref={ref} className="rpt-card" aria-label={title}>
      {/* v0.14: <h3>{title}</h3> */}
      <div className="share-head"><h3>{title}</h3><ShareImage target={ref} name={'report ' + title} label={'Share ' + title + ' as a picture'} /></div>
      {!shown.length ? <p className="muted small">No leads in this view.</p> : table ? (
        <table className="rpt-table"><thead><tr><th>{title.replace(/^By /, '')}</th><th>Leads</th><th>Share</th></tr></thead>
          <tbody>{shown.map((b) => <tr key={b.label}><td>{b.label}</td><td>{b.n}</td><td>{total ? Math.round((b.n / total) * 100) : 0}%</td></tr>)}</tbody></table>
      ) : (
        <div className="hbars">
          {shown.map((b) => (
            <button key={b.label} className="hbar" onClick={() => onPick?.(b)} title={`${b.label}: ${b.n} lead${b.n === 1 ? '' : 's'} (${total ? Math.round((b.n / total) * 100) : 0}%)`}>
              <span className="hbar-l">{b.label}</span>
              <span className="hbar-track"><span className="hbar-fill" style={{ width: `${(b.n / max) * 100}%` }} /></span>
              <span className="hbar-n">{b.n}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Leads per day: columns from the baseline, a hover title per day, axis labels in muted text. */
function Days({ leads, from, to, table }: { leads: Lead[]; from: number; to: number; table: boolean }) {
  const days: { t: number; n: number }[] = [];
  for (let t = dayStart(from); t <= to; t += DAY) days.push({ t, n: 0 });
  const idx = new Map(days.map((d, i) => [d.t, i]));
  for (const l of leads) { const i = idx.get(dayStart(l.createdAt)); if (i !== undefined) days[i].n++; }
  const max = Math.max(1, ...days.map((d) => d.n));
  const W = 320, H = 120, gap = days.length > 40 ? 1 : 2, bw = Math.max(1, (W - gap * (days.length - 1)) / days.length);
  const fmt = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const best = days.reduce((a, b) => (b.n > a.n ? b : a), days[0] ?? { t: 0, n: 0 });
  const ref = useRef<HTMLElement>(null); // v0.15: share this chart as a picture
  return (
    <section ref={ref} className="rpt-card" aria-label="Leads per day">
      {/* v0.14: <h3>Leads per day</h3> */}
      <div className="share-head"><h3>Leads per day</h3><ShareImage target={ref} name="report leads per day" label="Share Leads per day as a picture" /></div>
      {table ? (
        <table className="rpt-table"><thead><tr><th>Day</th><th>Leads</th></tr></thead><tbody>{days.filter((d) => d.n).reverse().map((d) => <tr key={d.t}><td>{fmt(d.t)}</td><td>{d.n}</td></tr>)}</tbody></table>
      ) : (
        <>
          <svg className="days" viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`Leads per day, highest ${best.n} on ${fmt(best.t)}`}>
            <line x1="0" x2={W} y1={H} y2={H} className="axis" />
            {days.map((d, i) => {
              const h = d.n ? Math.max(3, (d.n / max) * (H - 14)) : 0;
              return (
                <g key={d.t}>
                  <rect x={i * (bw + gap)} y={0} width={bw} height={H} className="hit"><title>{`${fmt(d.t)}: ${d.n} lead${d.n === 1 ? '' : 's'}`}</title></rect>
                  {h > 0 && <path className="col" d={`M${i * (bw + gap)},${H} v${-(h - Math.min(3, bw / 2))} q0,${-Math.min(3, bw / 2)} ${Math.min(3, bw / 2)},${-Math.min(3, bw / 2)} h${Math.max(0, bw - 2 * Math.min(3, bw / 2))} q${Math.min(3, bw / 2)},0 ${Math.min(3, bw / 2)},${Math.min(3, bw / 2)} V${H} z`}><title>{`${fmt(d.t)}: ${d.n} lead${d.n === 1 ? '' : 's'}`}</title></path>}
                </g>
              );
            })}
            {best.n > 0 && <text x={Math.min(W - 4, Math.max(4, idx.get(best.t)! * (bw + gap) + bw / 2))} y={Math.max(10, H - (best.n / max) * (H - 14) - 4)} textAnchor="middle" className="lbl">{best.n}</text>}
            <text x="0" y={H + 14} className="tick">{fmt(days[0]?.t ?? from)}</text>
            <text x={W} y={H + 14} textAnchor="end" className="tick">{fmt(days[days.length - 1]?.t ?? to)}</text>
          </svg>
        </>
      )}
    </section>
  );
}

/** v0.22: what each person captured, from every linked phone (all phones hold the same synced data) */
function TeamTable({ rows, onPick, picked, top }: { rows: TeamRow[]; onPick: (p: string) => void; picked: string; top?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + '%' : '-');
  return (
    <section ref={ref} className="rpt-card share-wrap team-rpt" aria-label="Team">
      <div className="share-head"><h3>Team</h3><ShareImage target={ref} name="report team" label="Share the team table as a picture" /></div>
      {rows.length < 2 && <p className="muted small">Only {rows[0]?.person ?? 'you'} so far. Link a teammate's phone in Setup › Team and their leads show here too.</p>}
      <div className="team-scroll">
        <table className="team-table">
          <thead><tr><th>Person</th><th>Leads</th><th>Today</th><th>{top || 'Top'}</th><th>Complete</th><th>Cards</th><th>Voice</th><th>Notes</th><th>Last active</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.person} className={picked === r.person ? 'on' : ''} onClick={() => onPick(picked === r.person ? '' : r.person)} title="Tap to show only this person">
                <th scope="row">{r.person}</th><td><b>{r.leads}</b></td><td>{r.today}</td><td>{pct(r.top, r.leads)}</td><td>{pct(r.complete, r.leads)}</td>
                <td>{r.cards}</td><td>{r.voice}</td><td>{r.notes}</td><td className="muted">{r.lastActive ? ago(r.lastActive) : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Tap a person to filter the whole report. Numbers cover the period and event picked above, from every linked phone.</p>
    </section>
  );
}

export default function Reports() {
  const kpiRef = useRef<HTMLDivElement>(null); // v0.15: share the numbers as a picture
  const all = useLiveQuery(() => db.leads.where('deleted').equals(0).toArray(), [], [] as Lead[]);
  const drafts = useLiveQuery(() => db.drafts.count(), [], 0);
  const [period, setPeriod] = useState<Period>('30');
  const [event, setEvent] = useState('');
  const [mate, setMate] = useState('');
  const [table, setTable] = useState(false);
  const [fus, setFus] = useState<FollowUpDue[]>([]);
  useEffect(() => { const t = new Date(); t.setDate(t.getDate() - 1); void followUps(t.toISOString().slice(0, 10)).then(setFus).catch(() => undefined); }, [all.length]);

  const now = Date.now();
  const from = period === 'all' ? Math.min(now, ...all.map((l) => l.createdAt)) : dayStart(now - (Number(period) - 1) * DAY);
  const events = useMemo(() => [...new Set(all.map((l) => l.eventName).filter((x): x is string => !!x))].sort(), [all]);
  const mates = useMemo(() => [...new Set(all.map((l) => who(l.createdBy)))].sort(), [all]);
  const leads = useMemo(() => all.filter((l) => l.createdAt >= from && (!event || l.eventName === event) && (!mate || who(l.createdBy) === mate)), [all, from, event, mate]);
  const prevFrom = from - (now - from), prev = period === 'all' ? 0 : all.filter((l) => l.createdAt >= prevFrom && l.createdAt < from && (!event || l.eventName === event) && (!mate || who(l.createdBy) === mate)).length;

  const total = leads.length;
  const quality = useLiveQuery(async () => (await db.picklists.get('leadQuality'))?.values ?? [], [], [] as string[]);
  const top = quality[0];
  const hot = top ? leads.filter((l) => l.leadQuality === top).length : 0;
  const complete = leads.filter((l) => !l.missingFields.length).length;
  const dups = leads.filter((l) => l.duplicateOf).length;
  const gaps = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of leads) for (const f of l.missingFields) m.set(f, (m.get(f) ?? 0) + 1);
    return [...m].map(([f, n]) => ({ label: (FIELD_LABELS as Record<string, string>)[f] ?? f, n })).sort((a, b) => b.n - a.n);
  }, [leads]);
  // v0.22: team table - cards, notes and voice added in the period (by the createdAt index, so old items are not read)
  const qFrom = period === 'all' ? 0 : from; // stable: "All" with no leads would change `from` on every render
  const extra = useLiveQuery(async () => ({
    cards: await db.cards.where('createdAt').aboveOrEqual(qFrom).toArray(),
    voice: await db.voice.where('createdAt').aboveOrEqual(qFrom).toArray(),
    notes: await db.notes.where('createdAt').aboveOrEqual(qFrom).toArray()
  }), [qFrom], { cards: [], voice: [], notes: [] });
  // the team table ignores the person filter (it is the filter), so it is worked out from the period and event only
  const teamLeads = useMemo(() => all.filter((l) => l.createdAt >= from && (!event || l.eventName === event)), [all, from, event]);
  const today0 = dayStart(now);
  const team = useMemo(() => teamStats(teamLeads, extra, { from: qFrom, today: today0, topQuality: top }), [teamLeads, extra, qFrom, top, today0]);
  const byQuality = useMemo(() => { const b = count(leads, (l) => l.leadQuality); const o = new Map(quality.map((q, i) => [q, i])); return b.sort((x, y) => (o.get(x.label) ?? 99) - (o.get(y.label) ?? 99)); }, [leads, quality]);

  async function exportReport() {
    const rows: string[][] = [['Report', 'Group', 'Value', 'Leads']];
    const add = (name: string, bars: Bar[]) => bars.forEach((b) => rows.push([name, name, b.label, String(b.n)]));
    rows.push(['Summary', 'Period', period === 'all' ? 'All time' : `Last ${period} days`, String(total)]);
    add('By quality', byQuality); add('By opportunity type', count(leads, (l) => l.opportunityType));
    add('By teammate', count(leads, (l) => who(l.createdBy))); add('By event', count(leads, (l) => l.eventName, 'No event'));
    /* v0.17: By status removed */ add('Missing details', gaps);
    rows.push(...teamCsvRows(team)); // v0.22
    const csv = '\ufeff' + rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
    downloadBlob(`BCS_report_${new Date().toISOString().slice(0, 10)}.csv`, new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    toast({ tone: 'ok', text: 'Report saved as CSV.' });
  }
  async function exportLeads(kind: 'csv' | 'xlsx') {
    if (!leads.length) return;
    const f = kind === 'csv' ? await exportCsv(leads) : await exportXlsx(leads);
    downloadBlob(f.name, f.blob);
    toast({ tone: 'ok', text: `${leads.length} leads saved as ${kind.toUpperCase()}.` });
  }
  // v0.23: Card Scanner's summary file, summary text and contacts file for the leads in this report
  const scopeText = [period === 'all' ? 'All time' : `Last ${period} days`, event || 'All events', mate || 'Everyone'].join(' · ');
  // v0.25: async function moreExport(kind: 'sum' | 'copy' | 'vcf') {
  async function moreExport(kind: 'sum' | 'copy' | 'vcf' | 'png') { // v0.26: summary picture
    if (!leads.length) return;
    try {
      if (kind === 'copy') { await navigator.clipboard.writeText(summaryText(await leadsSummary(leads, scopeText))); toast({ tone: 'ok', text: 'Summary copied. Paste it into a chat or email.' }); return; }
      // v0.26: a picture goes to the share sheet (WhatsApp, mail), the files are saved
      if (kind === 'png') { const p = await exportSummaryPng(leads, scopeText); await shareOrDownload(p.name, p.blob); return; }
      const f = kind === 'sum' ? await exportSummaryXlsx(leads, scopeText) : await exportVcf(leads);
      downloadBlob(f.name, f.blob);
      toast({ tone: 'ok', text: kind === 'sum' ? 'Summary saved as Excel.' : 'Contacts file saved.' });
    } catch (e) { toast({ tone: 'warn', text: 'Could not do that: ' + (e as Error).message }); }
  }
  const pick = (prefix: string) => (b: Bar) => { if (!b.label.startsWith('Other (') && b.label !== 'Not set') go('leads/' + prefix + encodeURIComponent(b.label)); };
  const delta = period === 'all' ? null : total - prev;

  return (
    <div className="screen">
      <p className="path">bcs://reports</p>
      <h1>Reports</h1>
      <div className="rpt-filters">
        <div className="seg" role="group" aria-label="Period">
          {(['7', '30', '90', 'all'] as Period[]).map((p) => <button key={p} className={period === p ? 'on' : ''} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p === 'all' ? 'All' : p + 'd'}</button>)}
        </div>
        <select aria-label="Event" value={event} onChange={(e) => setEvent(e.target.value)}><option value="">All events</option>{events.map((e) => <option key={e}>{e}</option>)}</select>
        <select aria-label="Teammate" value={mate} onChange={(e) => setMate(e.target.value)}><option value="">Everyone</option>{mates.map((m) => <option key={m}>{m}</option>)}</select>
        <button className={'chip sm' + (table ? ' on' : '')} aria-pressed={table} onClick={() => setTable(!table)}>Table view</button>
      </div>

      {/* v0.15: the four numbers can be shared as one picture */}
      <div ref={kpiRef} className="kpis share-wrap">
        <ShareImage target={kpiRef} name="report numbers" label="Share these numbers as a picture" className="corner" />
        <div className="kpi"><span className="kpi-l">Leads</span><b className="kpi-n">{total}</b><small className="muted">{delta === null ? 'all time' : `${delta >= 0 ? '+' : ''}${delta} vs previous ${period}d`}</small></div>
        <div className="kpi"><span className="kpi-l">{top || 'Top'} leads</span><b className="kpi-n">{hot}</b><small className="muted">{total ? Math.round((hot / total) * 100) : 0}% of leads</small></div>
        <div className="kpi"><span className="kpi-l">Complete</span><b className="kpi-n">{total ? Math.round((complete / total) * 100) : 0}%</b><small className="muted">{total - complete} need details</small></div>
        <div className="kpi"><span className="kpi-l">Duplicates</span><b className="kpi-n">{dups}</b><small className="muted">{drafts} scan{drafts === 1 ? '' : 's'} in Review</small></div>
      </div>

      <Days leads={leads} from={from} to={now} table={table} />
      {/* v0.22: one row per person across linked phones; tapping a row filters the report */}
      <TeamTable rows={team} picked={mate} onPick={setMate} top={top} />
      <HBars title="By quality" bars={byQuality} total={total} table={table} onPick={pick('q:')} />
      <HBars title="By opportunity type" bars={count(leads, (l) => l.opportunityType)} total={total} table={table} />
      <HBars title="By teammate" bars={count(leads, (l) => who(l.createdBy))} total={total} table={table} />
      <HBars title="By event" bars={count(leads, (l) => l.eventName, 'No event')} total={total} table={table} />
      <HBars title="By source" bars={count(leads, (l) => l.source, 'Not set')} total={total} table={table} />
      {/* v0.17: no Status chart (was HBars By status) */}
      <HBars title="Missing details" bars={gaps} total={total} table={table} onPick={() => go('leads/needs-info')} />

      <section className="rpt-card" aria-label="Follow-ups">
        <h3>Follow-ups from your notes</h3>
        {!fus.length ? <p className="muted small">No dates found in notes from today on. Write things like “call back on Friday” and they show here.</p> : (
          <ul className="fu-list">{fus.slice(0, 12).map((f, i) => <li key={i}><button className="link" onClick={() => go('lead/' + encodeURIComponent(f.leadId))}><b className="mono">{f.date}</b> {f.name}</button><small className="muted">{f.text}</small></li>)}</ul>
        )}
      </section>

      <section className="rpt-card">
        <h3>Export</h3>
        <div className="btn-col">
          <button className="btn wide" onClick={() => void exportReport()}>Save this report (CSV)</button>
          <button className="btn wide" disabled={!total} onClick={() => void exportLeads('xlsx')}>Save these {total} leads (Excel)</button>
          <button className="btn wide" disabled={!total} onClick={() => void exportLeads('csv')}>Save these {total} leads (CSV)</button>
          {/* v0.23 */}
          <button className="btn wide" disabled={!total} onClick={() => void moreExport('sum')}>Summary (Excel)</button>
          <button className="btn wide" disabled={!total} onClick={() => void moreExport('copy')}>Copy summary as text</button>
          <button className="btn wide" disabled={!total} onClick={() => void moreExport('png')}>Share summary as picture</button>{/* v0.26 */}
          <button className="btn wide" disabled={!total} onClick={() => void moreExport('vcf')}>Contacts file (.vcf)</button>
        </div>
      </section>
    </div>
  );
}
