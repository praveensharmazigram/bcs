// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.21: re-score the reading rules on lines saved by the browser bench (bench/results/lines.json),
 * without reading the photos again. Real data, so it runs only on this PC: npx vitest run bench/offline.test.ts
 * Skips itself when the saved lines are not there (for example in CI).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { parseCard } from '../src/parse/cardParser';
import { cardToLead } from '../src/parse/cardToLead';
import { scoreCard, summarize, BENCH_FIELDS, type TruthContact } from '../src/services/benchScore';
import type { OcrLine } from '../src/parse/types';

const LINES = 'bench/results/lines.json';

it.skipIf(!existsSync(LINES))('offline reading bench', async () => { // v0.25: async
  const truth: Record<string, TruthContact[]> = JSON.parse(readFileSync('bench/truth.json', 'utf8'));
  const saved: Record<string, OcrLine[]> = JSON.parse(readFileSync(LINES, 'utf8'));
  const rows = Object.entries(saved).map(([card, lines]) => {
    const f = cardToLead(parseCard(lines), 'IN', 'ocr');
    const got = { name: f.fullName, title: f.title, company: f.company, emails: f.emails?.map((e) => e.value), phones: f.phones?.map((p) => p.display),
      web: f.websites?.[0], city: f.address?.city, state: f.address?.state, country: f.address?.country };
    return { card, s: scoreCard(truth[card], f), got };
  });
  const sum = summarize(rows.map((r) => r.s));
  const out = [`Overall ${sum.overall}%`, Object.entries(sum.byField).map(([k, v]) => `${k} ${v.pct}%`).join(' · '), ''];
  for (const r of rows) {
    const bad = BENCH_FIELDS.filter((k) => r.s[k] !== undefined && r.s[k]! < 1);
    if (bad.length) out.push(`${r.card}: ${bad.map((k) => `${k}=${JSON.stringify((r.got as Record<string, unknown>)[k === 'emails' || k === 'phones' ? k : k] ?? null)}`).join('  ')}`);
  }
  // v0.25: source type and confidence per card, against how well the card was actually read
  const { sourceTypeOf, confidenceOf } = await import('../src/parse/readKind');
  out.push('', 'Card  type  confidence  score');
  for (const r of rows) {
    const p = parseCard(saved[r.card]);
    const vals = Object.values(r.s).filter((v): v is number => typeof v === 'number');
    out.push(`${r.card}  ${sourceTypeOf({ badge: p.badge })}  ${confidenceOf(saved[r.card], cardToLead(p, 'IN', 'ocr'))}  ${Math.round((vals.reduce((a, b) => a + b, 0) / (vals.length || 1)) * 100)}%`);
  }
  writeFileSync('bench/results/offline.txt', out.join('\n'));
  console.log(out.slice(0, 2).join('\n'));
});

// v0.24: several people per photo, on the whole-photo lines (bench/results/photo.json)
const PHOTO = 'bench/results/photo.json';
it.skipIf(!existsSync(PHOTO) || !existsSync(LINES))('offline several-people bench', async () => {
  const { splitPeople, fillShared } = await import('../src/parse/people');
  const { scoreCardMulti } = await import('../src/services/benchScore');
  const truth: Record<string, TruthContact[]> = JSON.parse(readFileSync('bench/truth.json', 'utf8'));
  const saved: Record<string, OcrLine[]> = JSON.parse(readFileSync(LINES, 'utf8'));
  const photo: Record<string, { lines: OcrLine[] }> = JSON.parse(readFileSync(PHOTO, 'utf8'));
  const read = (ls: OcrLine[]) => cardToLead(parseCard(ls), 'IN', 'ocr');
  let rightCount = 0;
  const out: string[] = [];
  const rows = Object.keys(saved).map((card) => {
    const groups = photo[card] ? splitPeople(photo[card].lines) : [saved[card]];
    const leads = groups.length > 1 ? groups.map((g) => fillShared(read(g), read(photo[card].lines))) : [read(saved[card])];
    if (leads.length === truth[card].length) rightCount++;
    if (leads.length > 1 || truth[card].length > 1) out.push(`${card}: want ${truth[card].length}, got ${leads.length}: ${leads.map((l) => `${l.fullName ?? '?'} / ${l.company ?? '?'} / ${l.emails?.[0]?.value ?? '?'}`).join(' | ')}`);
    return scoreCardMulti(truth[card], leads);
  });
  const sum = summarize(rows);
  writeFileSync('bench/results/people.txt', [`Overall ${sum.overall}%  people count right ${rightCount}/${rows.length}`, Object.entries(sum.byField).map(([k, v]) => `${k} ${v.pct}%`).join(' · '), '', ...out].join('\n'));
});
