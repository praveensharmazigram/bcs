// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.17: dev-only bench. Reads every photo in bench/cards with the app's own reader (scanCardNow) and scores it
 * against bench/truth.json. Photos and the answer key hold real people's details, so they stay out of git.
 * Add ?only=card03,card07 to run a few cards. The result is left on window.__bench for copying out.
 * v0.30: ?degrade=blur or ?degrade=dark makes a blurred or dark copy of every photo first, to measure hard photos
 * (the saved lines files are then left alone).
 */
import { scanCardNow } from '../src/services/scanQueue';
import { ensureSetup } from '../src/services/settings';
import { isPackReady, downloadPack } from '../src/services/models';
import { scoreCard, summarize, BENCH_FIELDS, type TruthContact, type FieldScores } from '../src/services/benchScore';

const st = document.getElementById('st')!;
const say = (t: string) => { st.textContent = t; };

// v0.30: a blurred or dark copy of the photo, the size the app reads it at
const degrade = new URLSearchParams(location.search).get('degrade');
async function spoil(blob: Blob, how: string): Promise<Blob> {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k));
  const g = c.getContext('2d')!;
  g.filter = how === 'blur' ? `blur(${(Math.max(c.width, c.height) / 1800 * 3.2).toFixed(1)}px)` : 'brightness(0.32) contrast(0.75)';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
}

async function main() {
  await ensureSetup();
  if (!(await isPackReady('ocr'))) { say('Downloading the card reader…'); await downloadPack('ocr', (d, t) => say(`Downloading the card reader… ${d.toFixed(0)}/${t.toFixed(0)} MB`)); }
  const truth: Record<string, TruthContact[]> = await (await fetch('/bench/truth.json')).json();
  const map = await (await fetch('/bench/map.tsv')).text().catch(() => '');
  const files = Object.fromEntries(map.split('\n').filter(Boolean).map((l) => { const [c, name] = l.split('\t'); return [c, name]; }));
  const only = new URLSearchParams(location.search).get('only')?.split(',');
  const rows: { card: string; ms: number; engine: string; s: FieldScores; got: Record<string, unknown>; lines?: unknown; photo?: unknown }[] = []; // v0.21: lines kept
  for (const card of Object.keys(truth).filter((c) => !only || only.includes(c))) {
    const ext = (files[card] ?? '.jpg').match(/\.\w+$/)?.[0]?.toLowerCase() ?? '.jpg';
    say(`Reading ${card} (${rows.length + 1}/${Object.keys(truth).length})…`);
    let blob: Blob | null = null;
    for (const e of [ext, '.jpg', '.jpeg', '.png']) { const r = await fetch(`/bench/cards/${card}${e}`); if (r.ok && (r.headers.get('content-type') ?? '').startsWith('image')) { blob = await r.blob(); break; } }
    if (!blob) { rows.push({ card, ms: 0, engine: 'missing', s: {}, got: {} }); continue; }
    if (degrade) blob = await spoil(blob, degrade); // v0.30
    const t0 = performance.now();
    try {
      const r = await scanCardNow(blob);
      const f = r.fields;
      rows.push({ card, ms: Math.round(performance.now() - t0), engine: r.engine, s: scoreCard(truth[card], f), got: {
        name: f.fullName || [f.firstName, f.lastName].filter(Boolean).join(' '), title: f.title, company: f.company,
        emails: f.emails?.map((e) => e.value), phones: f.phones?.map((p) => p.display), web: f.websites?.[0],
        city: f.address?.city, state: f.address?.state, country: f.address?.country }, lines: r.lines, photo: { lines: r.photoLines, ...r.photoSize } }); // v0.24: whole-photo lines
    } catch (e) { rows.push({ card, ms: 0, engine: 'error: ' + (e as Error).message, s: scoreCard(truth[card], {}), got: {} }); }
  }
  const sum = summarize(rows.map((r) => r.s));
  (window as unknown as { __bench: unknown }).__bench = { sum, rows };
  // v0.21: keep the read lines so rule changes can be scored offline (bench/offline.test.ts)
  if (!degrade) await fetch('/__bench/save', { method: 'POST', body: JSON.stringify(Object.fromEntries(rows.filter((x) => x.lines).map((x) => [x.card, x.lines]))) }).catch(() => undefined);
  if (!degrade) await fetch('/__bench/save?f=photo', { method: 'POST', body: JSON.stringify(Object.fromEntries(rows.filter((x) => x.photo).map((x) => [x.card, x.photo]))) }).catch(() => undefined); // v0.24
  say(`Done: ${rows.length} cards${degrade ? ' (' + degrade + ' copies)' : ''}.`); // v0.30: degrade
  document.getElementById('sum')!.innerHTML = `<h2>Overall ${sum.overall}%</h2><p>` + Object.entries(sum.byField).map(([k, v]) => `${k} ${v.pct}% (${v.n})`).join(' · ') + '</p>';
  const cls = (v?: number) => (v === undefined ? '' : v >= 1 ? 'f' : v > 0 ? 'h' : 'z');
  document.getElementById('tb')!.innerHTML = '<tr><th>card</th><th>ms</th>' + BENCH_FIELDS.map((k) => `<th>${k}</th>`).join('') + '<th>read</th></tr>' +
    rows.map((r) => `<tr><td>${r.card}</td><td>${r.ms}</td>` + BENCH_FIELDS.map((k) => `<td class="${cls(r.s[k])}">${r.s[k] === undefined ? '' : Math.round(r.s[k]! * 100)}</td>`).join('') +
      `<td>${JSON.stringify(r.got).replace(/</g, '&lt;')}</td></tr>`).join('');
}
main().catch((e) => say('Bench failed: ' + (e as Error).message));
