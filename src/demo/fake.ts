// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.9 preview: stand-ins for the parts that need a device or a downloaded model. The card reader returns the text of
 * the sample card that was just "photographed"; everything after that (parsing, duplicates, saving) is the real code.
 */
import type { OcrLine } from '../parse/types';
import { SAMPLE_CARDS, SAMPLE_TRANSCRIPTS } from './samples';

const pending: OcrLine[][] = [];
let rot = 0, said = 0;

/** Remember the text of a sample photo, in the order the photos are queued. */
export function expectLines(lines: OcrLine[]) { pending.push(lines); }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function demoOcr(blob: Blob): Promise<{ lines: OcrLine[]; width: number; height: number; ms: number }> {
  await wait(900);
  const bmp = typeof createImageBitmap === 'function' ? await createImageBitmap(blob).catch(() => null) : null;
  const width = bmp?.width ?? 1000, height = bmp?.height ?? 600;
  bmp?.close();
  let lines = pending.shift();
  if (!lines) {
    // a photo from the gallery: the preview has no card reader, so it reads as one of the sample cards
    const keys = Object.keys(SAMPLE_CARDS);
    const t = SAMPLE_CARDS[keys[rot++ % keys.length]].lines;
    const h = Math.max(14, height / 20);
    lines = t.map((text, i) => ({ text, x: width * 0.08, y: height * 0.08 + i * h * 1.5, w: width * 0.6, h, score: 0.95 }));
  }
  return { lines, width, height, ms: 900 };
}

export async function demoTranscribe(): Promise<{ text: string; language?: string }> {
  await wait(1500);
  return { text: SAMPLE_TRANSCRIPTS[said++ % SAMPLE_TRANSCRIPTS.length], language: 'en' };
}
