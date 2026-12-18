// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.10: import { useMemo, useState } from 'react';
import { useMemo, useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { go } from '../router';
// v0.10: import { exportCsv, exportXlsx, exportZip, shareOrDownload } from '../../services/export';
import { shareOrDownload } from '../../services/share';
import LeadCard from '../components/LeadCard';
import Sheet from '../components/Sheet';
import Icon from '../components/Icon';
import { startOfToday } from '../counts';

/**
 * v0.11 Leads: search, one row of filter chips (quality, needs info, today, type) and rich lead cards you can
 * swipe for Call, Email or Note. Select (or press and hold a card) picks leads; Export works on the picked
 * leads, or on everything shown when none are picked.
 * `preset` comes from the address: needs-info, today, or q:<quality>.
 */
export default function LeadsList({ preset }: { preset?: string }) {
  const leads = useLiveQuery(() => db.leads.where('deleted').equals(0).reverse().sortBy('updatedAt'), [], []);
  const cardCounts = useLiveQuery(async () => {
    const m: Record<string, number> = {};
    await db.cards.each((c) => { m[c.leadId] = (m[c.leadId] ?? 0) + 1; });
    return m;
  }, [], {} as Record<string, number>);
  const picklists = useLiveQuery(() => db.picklists.toArray(), [], []);
  const [q, setQ] = useState('');
  const [quality, setQuality] = useState(preset?.startsWith('q:') ? decodeURIComponent(preset.slice(2)) : '');
  const [opp, setOpp] = useState('');
  const [needs, setNeeds] = useState(preset === 'needs-info');
  const [today, setToday] = useState(preset === 'today');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const [sheet, setSheet] = useState<'' | 'type' | 'export'>('');
  const [busy, setBusy] = useState('');

  const t0 = startOfToday();
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return leads.filter((l) =>
      (!quality || l.leadQuality === quality) &&
      (!opp || l.opportunityType === opp) &&
      (!needs || l.missingFields.length > 0) &&
      (!today || l.createdAt >= t0) &&
      (!s || [l.leadId, l.fullName, l.company, l.title, l.eventName, ...l.emailKeys, ...l.phoneKeys, ...l.tags].some((v) => v?.toLowerCase().includes(s)))
    );
  }, [leads, q, quality, opp, needs, today, t0]);

  const pl = (k: string) => picklists.find((p) => p.key === k)?.values ?? [];
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const chosen = () => (sel.size ? shown.filter((l) => sel.has(l.leadId)) : shown);
  const any = !!(quality || opp || needs || today);
  const clearAll = () => { setQuality(''); setOpp(''); setNeeds(false); setToday(false); };
  const stopSelect = () => { setSelecting(false); setSel(new Set()); };

  // v0.11: long lists are drawn in steps, so the screen opens fast and scrolls smoothly
  const [limit, setLimit] = useState(60);
  const more = useRef<HTMLDivElement>(null);
  useEffect(() => { setLimit(60); }, [q, quality, opp, needs, today]);
  useEffect(() => {
    const el = more.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) setLimit((n) => n + 60); }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [limit, shown.length]);

  async function run(kind: 'csv' | 'xlsx' | 'zip') {
    setBusy(kind);
    try {
      // v0.10: const f = kind === 'csv' ? await exportCsv(chosen()) : kind === 'xlsx' ? await exportXlsx(chosen()) : await exportZip(chosen());
      // v0.11: the export code loads only when you export
      const { exportCsv, exportXlsx, exportZip } = await import('../../services/export');
      const f = kind === 'csv' ? await exportCsv(chosen()) : kind === 'xlsx' ? await exportXlsx(chosen()) : await exportZip(chosen());
      await shareOrDownload(f.name, f.blob);
    } finally { setBusy(''); }
  }

  return (
    <div className="screen leads-screen">
      <div className="topbar2">
        <div className="grow">
          <p className="path">bcs://leads</p>
          <h1>Leads <span className="count">{shown.length}</span></h1>
        </div>
        <button className={'iconbtn' + (selecting ? ' on' : '')} aria-label="Select leads" onClick={() => (selecting ? stopSelect() : setSelecting(true))}><Icon name="select" /></button>
        <button className="iconbtn" aria-label="Export" onClick={() => setSheet('export')}><Icon name="export" /></button>
        <button className="iconbtn primary" aria-label="New lead" onClick={() => go('new')}><Icon name="plus" /></button>
      </div>

      <div className="sticky-tools">
        <label className="searchbox">
          <Icon name="search" size={18} />
          <input placeholder="Search name, company, email, phone, ID…" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button className="bs-x" aria-label="Clear search" onClick={() => setQ('')}>×</button>}
        </label>
        <div className="chiprow">
          <button className={'chip' + (!any ? ' on' : '')} onClick={clearAll}>All</button>
          {pl('leadQuality').map((v) => <button key={v} className={'chip q ' + (quality === v ? 'on' : '')} onClick={() => setQuality(quality === v ? '' : v)}>{v}</button>)}
          <button className={'chip' + (needs ? ' on' : '')} onClick={() => setNeeds(!needs)}>Needs info</button>
          <button className={'chip' + (today ? ' on' : '')} onClick={() => setToday(!today)}>Today</button>
          <button className={'chip' + (opp ? ' on' : '')} onClick={() => setSheet('type')}>{opp || 'Type'} ▾</button>
        </div>
      </div>

      {selecting && <p className="muted small">Tap cards to pick them. {sel.size ? `${sel.size} picked.` : 'Export uses all shown leads until you pick some.'}</p>}

      <div className="lc-list">
        {/* v0.10: {shown.map((l) => ( */}
        {/* v0.11: draw the first 60 leads, then 60 more each time the end of the list comes into view */}
        {shown.slice(0, limit).map((l) => (
          <LeadCard key={l.id} l={l} cards={cardCounts[l.leadId] ?? 0} selecting={selecting} selected={sel.has(l.leadId)}
            onSelect={() => toggle(l.leadId)} onHold={() => { setSelecting(true); toggle(l.leadId); }} />
        ))}
        {shown.length > limit && <div ref={more} className="muted small center mono">&gt; loading more_</div>}
        {!shown.length && (
          <div className="empty">
            {leads.length ? <><p>No leads match these filters.</p><button className="btn" onClick={() => { clearAll(); setQ(''); }}>Clear filters</button></>
              : <><p>No leads yet.</p><button className="btn primary" onClick={() => go('new')}>Add a lead</button></>}
          </div>
        )}
        {shown.length > 0 && !selecting && <p className="muted small center hint">Swipe a card left to call, email or add a note.</p>}
      </div>

      {selecting && (
        <div className="selbar">
          <b>{sel.size || 'All'} {sel.size === 1 ? 'lead' : 'leads'}</b>
          <button className="btn sm" onClick={() => setSel(new Set(shown.map((l) => l.leadId)))}>Pick all</button>
          <button className="btn sm primary" onClick={() => setSheet('export')}>Export</button>
          <button className="btn sm ghost" onClick={stopSelect}>Done</button>
        </div>
      )}

      <Sheet open={sheet === 'type'} title="Opportunity type" onClose={() => setSheet('')}>
        <div className="optlist">
          <button className={'opt' + (!opp ? ' on' : '')} onClick={() => { setOpp(''); setSheet(''); }}>Any type</button>
          {pl('opportunityType').map((v) => <button key={v} className={'opt' + (opp === v ? ' on' : '')} onClick={() => { setOpp(v); setSheet(''); }}>{v}</button>)}
        </div>
      </Sheet>

      <Sheet open={sheet === 'export'} title={`Export ${sel.size ? sel.size + ' picked' : shown.length + ' shown'} lead${(sel.size || shown.length) === 1 ? '' : 's'}`} onClose={() => setSheet('')}>
        <div className="ways three">
          <button className="way" disabled={!!busy} onClick={() => run('csv')}><span className="way-ic"><Icon name="note" /></span><span className="way-t">CSV</span><small>Any spreadsheet or CRM</small></button>
          <button className="way" disabled={!!busy} onClick={() => run('xlsx')}><span className="way-ic"><Icon name="layers" /></span><span className="way-t">Excel</span><small>Formatted .xlsx</small></button>
          <button className="way" disabled={!!busy} onClick={() => run('zip')}><span className="way-ic"><Icon name="cards" /></span><span className="way-t">ZIP</span><small>Sheet plus card photos</small></button>
        </div>
        {busy && <p className="muted small mono">&gt; building {busy}…</p>}
        <button className="link" onClick={() => { setSheet(''); go('export'); }}>More export options ›</button>
      </Sheet>
    </div>
  );
}

// ---- v0.10 LeadsList.tsx, replaced in v0.11 by the card list above (kept for reference) ----
// v0.10: import { useMemo, useState } from 'react';
// v0.10: import { useLiveQuery } from 'dexie-react-hooks';
// v0.10: import { db } from '../../db/schema';
// v0.10: import { go, useRoute } from '../router';
// v0.10: import { QualityBadge } from '../components/Badge';
// v0.10: import { exportCsv, exportXlsx, exportZip, shareOrDownload } from '../../services/export';
//
// v0.10: export default function LeadsList() {
// v0.10:   const [, preset] = useRoute();
// v0.10:   const leads = useLiveQuery(() => db.leads.where('deleted').equals(0).reverse().sortBy('updatedAt'), [], []);
// v0.10:   const cardCounts = useLiveQuery(async () => {
// v0.10:     const m: Record<string, number> = {};
// v0.10:     await db.cards.each((c) => { m[c.leadId] = (m[c.leadId] ?? 0) + 1; });
// v0.10:     return m;
// v0.10:   }, [], {} as Record<string, number>);
// v0.10:   const picklists = useLiveQuery(() => db.picklists.toArray(), [], []);
// v0.10:   const [q, setQ] = useState('');
// v0.10:   const [quality, setQuality] = useState('');
// v0.10:   const [opp, setOpp] = useState('');
// v0.10:   const [needs, setNeeds] = useState(preset === 'needs-info');
// v0.10:   const [sel, setSel] = useState<Set<string>>(new Set());
// v0.10:   const [busy, setBusy] = useState('');
//
// v0.10:   const shown = useMemo(() => {
// v0.10:     const s = q.trim().toLowerCase();
// v0.10:     return leads.filter((l) =>
// v0.10:       (!quality || l.leadQuality === quality) &&
// v0.10:       (!opp || l.opportunityType === opp) &&
// v0.10:       (!needs || l.missingFields.length > 0) &&
// v0.10:       (!s || [l.leadId, l.fullName, l.company, l.title, l.eventName, ...l.emailKeys, ...l.phoneKeys, ...l.tags].some((v) => v?.toLowerCase().includes(s)))
// v0.10:     );
// v0.10:   }, [leads, q, quality, opp, needs]);
//
// v0.10:   const pl = (k: string) => picklists.find((p) => p.key === k)?.values ?? [];
// v0.10:   const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
// v0.10:   const chosen = () => (sel.size ? shown.filter((l) => sel.has(l.leadId)) : shown);
//
// v0.10:   async function run(kind: 'csv' | 'xlsx' | 'zip') {
// v0.10:     setBusy(kind);
// v0.10:     try {
// v0.10:       const f = kind === 'csv' ? await exportCsv(chosen()) : kind === 'xlsx' ? await exportXlsx(chosen()) : await exportZip(chosen());
// v0.10:       await shareOrDownload(f.name, f.blob);
// v0.10:     } finally { setBusy(''); }
// v0.10:   }
//
// v0.10:   return (
// v0.10:     <div className="screen">
// v0.10:       <div className="topbar">
// v0.10:         <h1>Leads <small className="muted">{shown.length}</small></h1>
// v0.10:         <button className="btn primary" onClick={() => go('new')}>＋ New</button>
// v0.10:       </div>
// v0.10:       <input className="search" placeholder="Search name, company, email, phone, ID…" value={q} onChange={(e) => setQ(e.target.value)} />
// v0.10:       <div className="filters">
// v0.10:         <select value={quality} onChange={(e) => setQuality(e.target.value)}><option value="">All quality</option>{pl('leadQuality').map((v) => <option key={v}>{v}</option>)}</select>
// v0.10:         <select value={opp} onChange={(e) => setOpp(e.target.value)}><option value="">All types</option>{pl('opportunityType').map((v) => <option key={v}>{v}</option>)}</select>
// v0.10:         <label className="check"><input type="checkbox" checked={needs} onChange={(e) => setNeeds(e.target.checked)} /> Needs info</label>
// v0.10:       </div>
// v0.10:       <div className="exportbar">
// v0.10:         <span className="muted small">{sel.size ? `${sel.size} selected` : 'All shown'}</span>
// v0.10:         <button className="btn sm" disabled={!!busy} onClick={() => run('csv')}>CSV</button>
// v0.10:         <button className="btn sm" disabled={!!busy} onClick={() => run('xlsx')}>Excel</button>
// v0.10:         <button className="btn sm" disabled={!!busy} onClick={() => run('zip')}>ZIP</button>
// v0.10:         {sel.size > 0 && <button className="link" onClick={() => setSel(new Set())}>Clear</button>}
// v0.10:       </div>
// v0.10:       <div className="list">
// v0.10:         {shown.map((l) => (
// v0.10:           <div key={l.id} className={'leadrow ' + (sel.has(l.leadId) ? 'sel' : '')}>
// v0.10:             <input type="checkbox" checked={sel.has(l.leadId)} onChange={() => toggle(l.leadId)} aria-label="Select" />
// v0.10:             <button className="leadmain" onClick={() => go('lead/' + encodeURIComponent(l.leadId))}>
// v0.10:               <div className="l1"><b>{l.fullName || '(no name)'}</b> <QualityBadge v={l.leadQuality} /></div>
// v0.10:               <div className="l2">{[l.title, l.company].filter(Boolean).join(' · ') || <span className="muted">No company</span>}</div>
// v0.10:               <div className="l3 muted">
// v0.10:                 {l.leadId}
// v0.10:                 {cardCounts[l.leadId] ? ` · ${cardCounts[l.leadId]} card${cardCounts[l.leadId] > 1 ? 's' : ''}` : ''}
// v0.10:                 {l.missingFields.length ? <span className="badge warn">Needs info</span> : null}
// v0.10:               </div>
// v0.10:             </button>
// v0.10:           </div>
// v0.10:         ))}
// v0.10:         {!shown.length && <p className="muted center">No leads yet. Tap ＋ New or use Capture.</p>}
// v0.10:       </div>
// v0.10:     </div>
// v0.10:   );
// v0.10: }
