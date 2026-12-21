// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * Background scan queue. Photos are saved as drafts first (so nothing is lost if the app closes),
 * then read one at a time: OCR -> split multi-card photos -> crop -> parse -> lead fields.
 * Drafts wait in the Review inbox until the user opens and saves them as leads.
 */
import { applyFixes } from './learn';
import { db } from '../db/schema';
import type { Draft, DraftCard, Side } from '../db/types';
import { uid } from '../utils/id';
// v0.14: import { downscale, cropBlob, thumbnail, dHashBlob } from '../utils/image';
// v0.29: import { downscale, cropBlob, thumbnail, dHashBlob, rotateBlob } from '../utils/image';
import { downscale, cropBlob, thumbnail, dHashBlob, rotateBlob, photoProblems } from '../utils/image';
import { cleanPhoto } from '../utils/cleanPhoto'; // v0.30
import { hamming } from '../utils/dhash';
import { ocrImage, OCR_ENGINE } from './ocr';
import { isAiReady, visionRead, VISION_ENGINE } from './localAi';
import type { ParsedCard } from '../parse/types';
import { parseCard } from '../parse/cardParser';
import { cardToLead } from '../parse/cardToLead';
import { clusterLines, padRegion } from '../parse/cluster';
import { splitPeople, fillShared } from '../parse/people'; // v0.24
import { sourceTypeOf, confidenceOf } from '../parse/readKind'; // v0.25
import type { OcrLine } from '../parse/types';
import { getSettings } from './settings';
import { readCodes, type FoundCode } from './codes';
import { parseCodePayload } from '../parse/codeParser';
import type { Lead } from '../db/types';

/** Default chosen for guide section 15, decision 4: up to 6 cards are read from one batch photo. */
export const MAX_CARDS_PER_PHOTO = 6;
/** Two card photos whose dHash differs by this many bits or fewer are treated as the same card. */
export const SAME_CARD_BITS = 6;

let running = false;
const listeners = new Set<() => void>();
export const onQueueChange = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const notify = () => listeners.forEach((f) => f());

export async function enqueueScan(kind: Draft['kind'], sources: { blob: Blob; side: Side }[]): Promise<string> {
  const now = Date.now();
  const d: Draft = { id: uid(), createdAt: now, updatedAt: now, kind, status: 'queued', sources, cards: [] };
  await db.drafts.add(d);
  void runQueue();
  return d.id;
}

/** Call once at start-up: picks up work left over from a closed app. */
export async function resumeQueue() {
  await db.drafts.where('status').equals('processing').modify({ status: 'queued' });
  void runQueue();
}

export async function retryDraft(id: string) {
  await db.drafts.update(id, { status: 'queued', error: undefined, updatedAt: Date.now() });
  void runQueue();
}

export async function retryFailed() {
  await db.drafts.where('status').equals('failed').modify({ status: 'queued', error: undefined });
  void runQueue();
}

export async function runQueue() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const next = await db.drafts.where('status').equals('queued').sortBy('createdAt');
      if (!next.length) break;
      await processDraft(next[0]);
      notify();
    }
  } finally {
    running = false;
  }
  // v0.15: read cards become leads by themselves
  void import('./autoLead').then((m) => m.autoSaveReady()).then((n) => { if (n) notify(); }).catch(() => undefined);
}

async function setStep(id: string, progress: string) {
  await db.drafts.update(id, { status: 'processing', progress, updatedAt: Date.now() });
}

/** v0.5: how much useful contact data a parse found; used to pick between the card reader and smart scan. */
export function cardScore(p: ParsedCard): number {
  return (p.fullName ? 3 : 0) + (p.company ? 2 : 0) + (p.title ? 1 : 0) + Math.min(2, p.emails.length) * 3 + Math.min(2, p.phones.length) * 2 + (p.websites.length ? 1 : 0);
}

/** v0.5: true when the card reader's result looks weak (handwriting, glare, unusual layout). */
export function readerUnsure(lines: OcrLine[], p: ParsedCard): boolean {
  if (lines.length < 3) return true;
  const avg = lines.reduce((a, l) => a + l.score, 0) / lines.length;
  return avg < 0.85 || cardScore(p) < 6;
}

/**
 * v0.5: read the photo again with the smart scan model when it is downloaded and the setting allows it,
 * and keep whichever reading found more contact details.
 */
// v0.25: hand = the card reader read the text poorly and the smart scan model read it better: handwriting
async function smartRead(blob: Blob, lines: OcrLine[], mode: 'off' | 'auto' | 'always'): Promise<{ lines: OcrLine[]; engine: string; hand?: boolean }> {
  if (mode === 'off' || !(await isAiReady('vision').catch(() => false))) return { lines, engine: OCR_ENGINE };
  if (mode === 'auto' && !readerUnsure(lines, parseCard(lines))) return { lines, engine: OCR_ENGINE };
  try {
    const v = await visionRead(blob);
    // v0.25: if (...) return { lines: v.lines, engine: VISION_ENGINE };
    if (v.lines.length && cardScore(parseCard(v.lines)) > cardScore(parseCard(lines))) return { lines: v.lines, engine: VISION_ENGINE, hand: meanScore(lines) < 0.75 };
  } catch { /* keep the card reader's result */ }
  return { lines, engine: OCR_ENGINE };
}

/** v0.5: the card reader, or the smart scan model alone when only that one is downloaded. */
// v0.30: hard = look harder (blurry or dark photo)
async function readAny(blob: Blob, hard = false): Promise<{ lines: OcrLine[]; width: number; height: number; vision?: boolean }> {
  try {
    // v0.29: return await ocrImage(blob);
    return await ocrImage(blob, hard);
  } catch (e) {
    if ((e as Error)?.message === 'OCR_NOT_DOWNLOADED' && (await isAiReady('vision').catch(() => false))) return { ...(await visionRead(blob)), vision: true };
    throw e;
  }
}

/**
 * v0.15: the card can be anywhere in the photo and at any angle. Sideways text (lines taller than wide) or a
 * weak reading means the card may be turned, so the photo is turned and read again, keeping the best reading.
 * The saved photo is then cut down to the card's text area, so an off-centre card still gives a tidy picture.
 */
const meanScore = (ls: OcrLine[]) => (ls.length ? ls.reduce((s, l) => s + l.score, 0) / ls.length : 0);
const readingScore = (ls: OcrLine[]) => meanScore(ls) * Math.min(1, ls.length / 4) + cardScore(parseCard(ls)) * 0.05;

async function readUpright(blob: Blob) {
  let best = { blob, ...(await readAny(blob)) };
  if (best.vision) return best;
  const sideways = best.lines.filter((l) => l.h > l.w * 1.4).length > best.lines.length / 2;
  const weak = meanScore(best.lines) < 0.75 || best.lines.length < 3;
  // v0.30: if (!sideways && !weak) return best;
  if (sideways || weak) {
    for (const deg of (sideways ? [90, 270] : [180]) as (90 | 180 | 270)[]) {
      const turned = await rotateBlob(blob, deg);
      const r = await readAny(turned.blob).catch(() => null);
      if (r && readingScore(r.lines) > readingScore(best.lines)) best = { ...turned, ...r };
    }
  }
  // v0.30: a blurry or dark photo, or a reading that still looks unsure, is read once more from a cleaned copy
  // (contrast stretched, dark tones lifted, letters sharpened). The better reading is kept; the saved photo stays as taken.
  if (readerUnsure(best.lines, parseCard(best.lines)) || (await photoProblems(best.blob).catch(() => [])).length) {
    const r = await readAny(await cleanPhoto(best.blob), true).catch(() => null);
    if (r && readingScore(r.lines) > readingScore(best.lines)) best = { ...best, lines: r.lines };
  }
  return best;
}

/** v0.15: cuts the photo down to the biggest group of text (the card), with a margin; keeps it whole if unsure */
async function cropToCard(r: { blob: Blob; width: number; height: number; lines: OcrLine[] }) {
  const groups = clusterLines(r.lines).sort((a, b) => b.lines.length - a.lines.length);
  if (!groups.length) return r;
  // v0.15: const box = padRegion(groups[0], r.width, r.height, 0.18);
  // v0.17: a card's other text blocks (a second column, the logo and address side) sit right next to the main block,
  // so they join it; a different card further away does not. Before, a two-column card lost one column.
  const card = { ...groups[0], lines: [...groups[0].lines] };
  for (let grew = true; grew;) {
    grew = false;
    for (const g of groups) {
      if (g.lines.every((l) => card.lines.includes(l))) continue;
      const dx = Math.max(0, Math.max(card.x, g.x) - Math.min(card.x + card.w, g.x + g.w));
      const dy = Math.max(0, Math.max(card.y, g.y) - Math.min(card.y + card.h, g.y + g.h));
      // gaps are measured against the photo: blocks of one card are close, another card lies further off
      const near = Math.max(r.width, r.height) * 0.2;
      if (dx > near || dy > near) continue;
      const x = Math.min(card.x, g.x), y = Math.min(card.y, g.y);
      Object.assign(card, { x, y, w: Math.max(card.x + card.w, g.x + g.w) - x, h: Math.max(card.y + card.h, g.y + g.h) - y });
      card.lines.push(...g.lines);
      grew = true;
    }
  }
  const box = padRegion(card, r.width, r.height, 0.18);
  if (box.w * box.h > r.width * r.height * 0.8) return r; // already fills the photo
  const blob = await cropBlob(r.blob, box);
  // v0.15: const lines = r.lines.filter((l) => groups[0].lines.includes(l)).map(...)
  // v0.17: every line inside the card box is kept (short lines clusterLines leaves out, such as a lone "India")
  const inside = (l: OcrLine) => l.x + l.w / 2 >= box.x && l.x + l.w / 2 <= box.x + box.w && l.y + l.h / 2 >= box.y && l.y + l.h / 2 <= box.y + box.h;
  const lines = r.lines.filter(inside).map((l) => ({ ...l, x: l.x - box.x, y: l.y - box.y }));
  return { blob, width: box.w, height: box.h, lines };
}

async function processDraft(d: Draft) {
  const s = await getSettings();
  // v0.7: a card cut from a group photo whose reading was cut short (app closed) holds no photo of its own;
  // the group photo is read again and makes it afresh
  if (d.parentId && !d.sources.length && d.status !== 'ready') { await db.drafts.delete(d.id); return; }
  try {
    await setStep(d.id, 'Preparing photo');
    const prepared = await Promise.all(d.sources.map(async (x) => ({ ...(await downscale(x.blob, 1800)), side: x.side })));

    if (d.kind === 'batch-source') {
      await setStep(d.id, 'Finding cards in the photo');
      const src = prepared[0];
      // v0.4: const { lines } = await ocrImage(src.blob);
      const { lines } = await readAny(src.blob);
      const regions = clusterLines(lines).slice(0, MAX_CARDS_PER_PHOTO);
      // v0.7: drop cards left over from an earlier, interrupted reading of this same photo
      await db.drafts.filter((x) => x.parentId === d.id).delete();
      if (regions.length <= 1) {
        // v0.2: await finish(d, [{ blob: src.blob, side: 'F' }], lines, s.defaultCountry);
        const sr = await smartRead(src.blob, lines, s.smartScan ?? 'auto');
        await finish(d, [{ blob: src.blob, side: 'F' }], sr.lines, s.defaultCountry, sr.engine, { hand: sr.hand }); // v0.25: hand
        return;
      }
      for (const [i, r] of regions.entries()) {
        await setStep(d.id, `Reading card ${i + 1} of ${regions.length}`);
        const box = padRegion(r, src.width, src.height);
        const crop = await cropBlob(src.blob, box);
        // v0.13: const child: Draft = { id: uid(), createdAt: d.createdAt + i + 1, updatedAt: Date.now(), kind: 'card', status: 'processing', sources: [], cards: [], parentId: d.id };
        // v0.13: each card cut from the photo gets the note, voice notes, quality and type given after the scan so far
        const now = await db.drafts.get(d.id);
        const child: Draft = { id: uid(), createdAt: d.createdAt + i + 1, updatedAt: Date.now(), kind: 'card', status: 'processing', sources: [], cards: [], parentId: d.id,
          followUp: now?.followUp, voice: now?.voice, voicePartial: now?.voicePartial };
        await db.drafts.add(child);
        const shifted = r.lines.map((l) => ({ ...l, x: l.x - box.x, y: l.y - box.y }));
        // v0.2: await finish(child, [{ blob: crop, side: 'F' }], shifted, s.defaultCountry);
        const sr = await smartRead(crop, shifted, s.smartScan ?? 'auto');
        await finish(child, [{ blob: crop, side: 'F' }], sr.lines, s.defaultCountry, sr.engine, { hand: sr.hand }); // v0.25: hand
      }
      await db.drafts.delete(d.id); // the cut-out cards replace the group photo
      return;
    }

    // single card, or front + back: read every side and parse the text together
    const all: OcrLine[] = [];
    let yOff = 0;
    let engine = OCR_ENGINE;
    let hand = false; // v0.25: a side was handwriting
    for (const [i, p] of prepared.entries()) {
      await setStep(d.id, prepared.length > 1 ? `Reading side ${i + 1} of ${prepared.length}` : 'Reading card');
      // v0.2: const { lines, height } = await ocrImage(p.blob);
      // v0.14: const r0 = await readAny(p.blob);
      // v0.15: any position, any angle: turn the photo upright if needed, then cut it down to the card
      const up = await readUpright(p.blob);
      // v0.24: several people on one photo (Card Scanner "Contacts On Image"): one lead each
      if (prepared.length === 1 && !up.vision) {
        const people = splitPeople(up.lines);
        if (people.length > 1) { await readPeople(d, up, people, s); return; }
      }
      const r0 = up.vision ? up : await cropToCard(up);
      p.blob = r0.blob;
      const sr = up.vision ? { lines: r0.lines, engine: VISION_ENGINE } : await smartRead(r0.blob, r0.lines, s.smartScan ?? 'auto');
      if (sr.engine !== OCR_ENGINE) { engine = sr.engine; await setStep(d.id, 'Reading handwriting'); }
      if ('hand' in sr && sr.hand) hand = true; // v0.25
      const lines = sr.lines;
      const height = r0.height;
      all.push(...lines.map((l) => ({ ...l, y: l.y + yOff })));
      yOff += height + 50;
    }
    // v0.2: await finish(d, prepared.map((p) => ({ blob: p.blob, side: p.side })), all, s.defaultCountry);
    // v0.25: await finish(d, prepared.map((p) => ({ blob: p.blob, side: p.side })), all, s.defaultCountry, engine);
    await finish(d, prepared.map((p) => ({ blob: p.blob, side: p.side })), all, s.defaultCountry, engine, { hand });
  } catch (e) {
    const err = String((e as Error)?.message ?? e);
    await db.drafts.update(d.id, {
      status: 'failed',
      error: err === 'OCR_NOT_DOWNLOADED' ? 'The card reader is not downloaded yet. Open Settings > AI models.' : err,
      progress: undefined,
      updatedAt: Date.now(),
      // keep the photos as cards so the user can still save the lead by hand
      cards: d.cards.length ? d.cards : await Promise.all(d.sources.map(async (x) => ({ blob: x.blob, side: x.side, thumb: await thumbnail(x.blob).catch(() => undefined) })))
    });
  }
}

/**
 * v0.24: one draft per person found on the photo, like a group photo of cards. Each person's part of the photo is
 * cut out and read; details the people share (company, website, address) come from the whole card.
 */
async function readPeople(d: Draft, up: { blob: Blob; width: number; height: number; lines: OcrLine[] }, people: OcrLine[][], s: Awaited<ReturnType<typeof getSettings>>) {
  await db.drafts.filter((x) => x.parentId === d.id).delete(); // left over from an interrupted reading
  const whole = cardToLead(parseCard(up.lines), s.defaultCountry, 'ocr');
  const now = await db.drafts.get(d.id);
  for (const [i, group] of people.entries()) {
    await setStep(d.id, `Reading person ${i + 1} of ${people.length}`);
    const x = Math.min(...group.map((l) => l.x)), y = Math.min(...group.map((l) => l.y));
    const w = Math.max(...group.map((l) => l.x + l.w)) - x, h = Math.max(...group.map((l) => l.y + l.h)) - y;
    const box = padRegion({ x, y, w, h }, up.width, up.height);
    const crop = await cropBlob(up.blob, box);
    const child: Draft = { id: uid(), createdAt: d.createdAt + i + 1, updatedAt: Date.now(), kind: 'card', status: 'processing', sources: [], cards: [], parentId: d.id,
      followUp: now?.followUp, voice: now?.voice, voicePartial: now?.voicePartial };
    await db.drafts.add(child);
    const shifted = group.map((l) => ({ ...l, x: l.x - box.x, y: l.y - box.y }));
    const sr = await smartRead(crop, shifted, s.smartScan ?? 'auto');
    await finish(child, [{ blob: crop, side: 'F' }], sr.lines, s.defaultCountry, sr.engine,
      { whole, note: `person ${i + 1} of ${people.length} on one photo - please check the details are theirs`, hand: sr.hand }); // v0.25: hand
  }
  await db.drafts.delete(d.id); // the people replace the photo
}

// v0.4: async function finish(d: Draft, imgs: { blob: Blob; side: Side }[], lines: OcrLine[], defaultCountry: string) {
// v0.24: extra = the whole card's reading (shared details) and a note, for a photo with several people
// v0.25: extra.hand = read as handwriting (Source Type)
async function finish(d: Draft, imgs: { blob: Blob; side: Side }[], lines: OcrLine[], defaultCountry: string, engine: string = OCR_ENGINE, extra?: { whole?: Partial<Lead>; note?: string; hand?: boolean }) {
  const parsed = parseCard(lines);
  // v0.3: many cards carry a QR code (often a vCard). Its data is exact, so it is used first; OCR fills the rest.
  let fromCodes: Partial<Lead> = {};
  const codeNotes: string[] = [];
  for (const im of imgs) {
    for (const c of await readCodes(im.blob).catch(() => [] as FoundCode[])) {
      const pc = parseCodePayload(c.text, c.format, defaultCountry);
      if (pc.isContact) fromCodes = mergeLeadFields(fromCodes, pc.fields);
      if (pc.note && !pc.isContact) codeNotes.push(pc.note);
    }
  }
  const cards: DraftCard[] = [];
  for (const im of imgs) {
    const dHash = await dHashBlob(im.blob).catch(() => undefined);
    cards.push({ blob: im.blob, side: im.side, thumb: await thumbnail(im.blob), dHash, ocrText: parsed.rawText, sameAsLeadId: dHash ? await findSameCard(dHash, d.id) : undefined });
  }
  await db.drafts.update(d.id, {
    status: 'ready',
    progress: undefined,
    error: undefined,
    cards,
    sources: [], // originals no longer needed; the (downscaled) card images are kept
    // v0.2: fields: cardToLead(parsed, defaultCountry, 'ocr'),
    // v0.2: unused: parsed.unused,
    // v0.4: fields: mergeLeadFields(fromCodes, cardToLead(parsed, defaultCountry, 'ocr')),
    // v0.13: fields: mergeLeadFields(fromCodes, cardToLead(parsed, defaultCountry, engine === OCR_ENGINE ? 'ocr' : 'vlm')),
    // v0.14: the same reading is corrected the way you corrected it before
    // v0.14: fields: (await applyFixes(mergeLeadFields(fromCodes, cardToLead(parsed, defaultCountry, engine === OCR_ENGINE ? 'ocr' : 'vlm')))).fields,
    // v0.15: also say where the QR code and the printed card disagree (Card Scanner rule)
    fields: await (async () => {
      const fromCard = cardToLead(parsed, defaultCountry, engine === OCR_ENGINE ? 'ocr' : 'vlm');
      // v0.24: const f = (await applyFixes(mergeLeadFields(fromCodes, fromCard))).fields;
      // v0.24: const checks = [...qrChecks(fromCodes, fromCard), ...(fromCard.checks ?? [])];
      const f0 = (await applyFixes(mergeLeadFields(fromCodes, fromCard))).fields;
      const f = extra?.whole ? fillShared(f0, extra.whole) : f0;
      const checks = [...(extra?.note ? [extra.note] : []), ...qrChecks(fromCodes, fromCard), ...(fromCard.checks ?? [])];
      // v0.24: return checks.length ? { ...f, checks } : f;
      const kind = { sourceType: sourceTypeOf({ badge: parsed.badge, handwritten: extra?.hand }), scanConfidence: confidenceOf(lines, f) }; // v0.25
      return checks.length ? { ...f, ...kind, checks } : { ...f, ...kind };
    })(),
    unused: [...codeNotes, ...parsed.unused],
    // v0.4: engine: OCR_ENGINE,
    engine,
    updatedAt: Date.now()
  });
}

/**
 * v0.15: read one card photo straight away, for "Scan card" inside the lead form (no Review step).
 * Same steps as the queue: upright, cut to the card, smart scan when unsure, QR codes first, then the card text.
 */
// v0.17: export async function scanCardNow(photo: Blob): Promise<{ fields: Partial<Lead>; card: DraftCard; engine: string; unused: string[] }> {
export async function scanCardNow(photo: Blob): Promise<{ fields: Partial<Lead>; card: DraftCard; engine: string; unused: string[]; lines: OcrLine[]; photoLines: OcrLine[]; photoSize: { w: number; h: number } }> { // v0.24
  const s = await getSettings();
  const prepared = await downscale(photo, 1800);
  const up = await readUpright(prepared.blob);
  // v0.24: const r0 = up.vision ? up : await cropToCard(up);
  // v0.24: with several people on the photo, the form takes the first one and says so
  const people = up.vision ? [up.lines] : splitPeople(up.lines);
  const r0 = up.vision ? up : await cropToCard(people.length > 1 ? { ...up, lines: people[0] } : up);
  const sr = up.vision ? { lines: r0.lines, engine: VISION_ENGINE } : await smartRead(r0.blob, r0.lines, s.smartScan ?? 'auto');
  const parsed = parseCard(sr.lines);
  let fromCodes: Partial<Lead> = {};
  const codeNotes: string[] = [];
  for (const c of await readCodes(prepared.blob).catch(() => [] as FoundCode[])) {
    const pc = parseCodePayload(c.text, c.format, s.defaultCountry);
    if (pc.isContact) fromCodes = mergeLeadFields(fromCodes, pc.fields);
    else if (pc.note) codeNotes.push(pc.note);
  }
  const fromCard = cardToLead(parsed, s.defaultCountry, sr.engine === OCR_ENGINE ? 'ocr' : 'vlm');
  // v0.24: const f = (await applyFixes(mergeLeadFields(fromCodes, fromCard))).fields;
  // v0.24: const checks = [...qrChecks(fromCodes, fromCard), ...(fromCard.checks ?? [])];
  const f0 = (await applyFixes(mergeLeadFields(fromCodes, fromCard))).fields;
  // v0.25: const f = people.length > 1 ? fillShared(...) : f0;
  const f1 = people.length > 1 ? fillShared(f0, cardToLead(parseCard(up.lines), s.defaultCountry, 'ocr')) : f0;
  const f = { ...f1, sourceType: sourceTypeOf({ badge: parsed.badge, handwritten: 'hand' in sr && sr.hand }), scanConfidence: confidenceOf(sr.lines, f1) }; // v0.25
  const many = people.length > 1 ? [`this photo has ${people.length} people - only the first is filled in, scan the others from the Scan screen`] : [];
  const checks = [...many, ...qrChecks(fromCodes, fromCard), ...(fromCard.checks ?? [])];
  const card: DraftCard = { blob: r0.blob, side: 'F', thumb: await thumbnail(r0.blob).catch(() => undefined), ocrText: parsed.rawText, dHash: await dHashBlob(r0.blob).catch(() => undefined) };
  // v0.17: return { fields: checks.length ? { ...f, checks } : f, card, engine: sr.engine, unused: [...codeNotes, ...parsed.unused] };
  // v0.21: the read lines too, so the reading bench can test rule changes without reading the photo again
  // v0.21: return { ..., lines: sr.lines };
  // v0.24: the whole photo's lines too (before the cut to one card), for the several-people bench
  return { fields: checks.length ? { ...f, checks } : f, card, engine: sr.engine, unused: [...codeNotes, ...parsed.unused], lines: sr.lines, photoLines: up.lines, photoSize: { w: up.width, h: up.height } };
}

/** Look for the same card already saved on a lead (or waiting in another draft). */
export async function findSameCard(dHash: string, selfDraftId?: string): Promise<string | undefined> {
  let hit: string | undefined;
  await db.cards.each((c) => { if (!hit && c.dHash && hamming(c.dHash, dHash) <= SAME_CARD_BITS) hit = c.leadId; });
  if (hit) return hit;
  await db.drafts.where('status').equals('ready').each((x) => {
    if (!hit && x.id !== selfDraftId && x.cards.some((c) => c.dHash && hamming(c.dHash, dHash) <= SAME_CARD_BITS)) hit = 'draft:' + x.id;
  });
  return hit;
}

/** v0.15: notes on what the QR code filled in and where it differs from the printed card (the QR value is used). */
export function qrChecks(qr: Partial<Lead>, card: Partial<Lead>): string[] {
  const notes: string[] = [];
  const filled: string[] = [];
  const same = (a?: string, b?: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
  const one = (label: string, q?: string, c?: string) => {
    if (!q?.trim()) return;
    if (!c?.trim()) filled.push(label);
    else if (!same(q, c)) notes.push(`QR ${label.toLowerCase()} differs from the card: QR says '${q}', card says '${c}'`);
  };
  one('Name', qr.fullName, card.fullName);
  one('Company', qr.company, card.company);
  one('Title', qr.title, card.title);
  one('LinkedIn', qr.linkedin, card.linkedin);
  const newEmails = (qr.emails ?? []).filter((e) => !(card.emails ?? []).some((x) => same(x.value, e.value)));
  if (newEmails.length) filled.push('Email');
  const digits = (s: string) => s.replace(/\D/g, '').replace(/^0+/, '');
  const newPhones = (qr.phones ?? []).filter((p) => !(card.phones ?? []).some((x) => digits(x.e164).endsWith(digits(p.e164)) || digits(p.e164).endsWith(digits(x.e164))));
  if (newPhones.length) filled.push('Phone');
  if ((qr.websites ?? []).some((w) => !(card.websites ?? []).includes(w))) filled.push('Website');
  if (filled.length) notes.unshift('from the QR code: ' + filled.join(', ') + ' filled in');
  return notes;
}

/** Fill gaps in `a` from `b` (a wins); contact lists are combined without duplicates. */
export function mergeLeadFields(a: Partial<Lead>, b: Partial<Lead>): Partial<Lead> {
  const out: Partial<Lead> = { ...b, ...Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== '')) };
  out.emails = [...(a.emails ?? []), ...(b.emails ?? [])].filter((e, i, arr) => arr.findIndex((x) => x.value === e.value) === i).map((e, i) => ({ ...e, primary: i === 0 }));
  out.phones = [...(a.phones ?? []), ...(b.phones ?? [])].filter((p, i, arr) => arr.findIndex((x) => x.e164 === p.e164) === i).map((p, i) => ({ ...p, primary: i === 0 }));
  out.websites = [...new Set([...(a.websites ?? []), ...(b.websites ?? [])])];
  out.address = a.address && Object.values(a.address).some(Boolean) ? { ...b.address, ...a.address } : b.address;
  out.fieldSources = { ...(b.fieldSources ?? {}), ...(a.fieldSources ?? {}) };
  for (const k of ['emails', 'phones', 'websites'] as const) if (!out[k]?.length) delete out[k];
  if (!out.address) delete out.address;
  return out;
}

/** v0.3: a QR code or barcode scanned in QR mode becomes a ready draft straight away (no OCR needed). */
export async function addCodeDraft(code: FoundCode, snapshot?: Blob): Promise<{ id: string; isContact: boolean }> {
  const s = await getSettings();
  const pc = parseCodePayload(code.text, code.format, s.defaultCountry);
  const now = Date.now();
  const cards: DraftCard[] = snapshot && pc.isContact ? [{ blob: snapshot, side: 'O', thumb: await thumbnail(snapshot).catch(() => undefined), ocrText: code.text }] : [];
  const d: Draft = { id: uid(), createdAt: now, updatedAt: now, kind: 'qr', status: 'ready', sources: [], cards, fields: pc.fields, unused: pc.note ? [pc.note] : [], engine: 'code:' + code.format };
  await db.drafts.add(d);
  notify();
  return { id: d.id, isContact: pc.isContact };
}
