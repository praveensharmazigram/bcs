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

it.skipIf(!existsSync(LINES))('offline reading bench', () => {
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
  writeFileSync('bench/results/offline.txt', out.join('\n'));
  console.log(out.slice(0, 2).join('\n'));
});
