/** v0.9: the preview's sample data loads and its sample scans are read by the real pipeline. */
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../src/demo/flag', () => ({ DEMO: true }));
vi.mock('../src/utils/image', () => ({
  downscale: async (b: Blob) => ({ blob: b, width: 1000, height: 600 }),
  cropBlob: async (b: Blob) => b,
  thumbnail: async (b: Blob) => b,
  dHashBlob: async () => '0f0f0f0f0f0f0f0f',
  loadBitmap: async () => ({ width: 1000, height: 600, close() {} }),
  photoProblems: async () => [] // v0.30: the reader checks the photo before a second, stronger read
}));
vi.mock('../src/demo/samples', async (orig) => {
  const real = await orig<typeof import('../src/demo/samples')>();
  const lay = (texts: string[], ox = 0, oy = 0, k = 1) => texts.map((text, i) => ({ text, x: ox + 80 * k, y: oy + (70 + i * 60) * k, w: 400 * k, h: 30 * k, score: 0.97 }));
  return {
    ...real,
    cardPhoto: async (key: string, side: 'F' | 'B' = 'F') => ({ blob: new Blob(['x'], { type: 'image/jpeg' }), lines: lay(side === 'B' && real.SAMPLE_CARDS[key].back ? real.SAMPLE_CARDS[key].back! : real.SAMPLE_CARDS[key].lines) }),
    batchPhoto: async (keys: string[]) => ({ blob: new Blob(['x'], { type: 'image/jpeg' }), lines: keys.flatMap((k, i) => lay(real.SAMPLE_CARDS[k].lines, (i % 2) * 700, Math.floor(i / 2) * 700, 0.5)) })
  };
});

describe('preview sample data', () => {
  it('seeds leads, duplicates, voice and reads the queued sample scans', async () => {
    vi.stubGlobal('window', globalThis);
    const { seedDemo } = await import('../src/demo/seed');
    const { db } = await import('../src/db/schema');
    await seedDemo();
    expect(await db.leads.count()).toBe(9);
    expect(await db.dupLog.count()).toBeGreaterThan(0);
    expect(await db.fieldDefs.count()).toBe(4);
    expect(await db.cards.count()).toBe(6);
    const s = await db.settings.get('settings');
    expect(s?.requiredFields).toEqual([]);
    for (let i = 0; i < 60; i++) {
      if ((await db.drafts.where('status').anyOf('queued', 'processing').count()) === 0 && (await db.voice.where('status').equals('done').count()) === 3) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    // v0.15a: const drafts = await db.drafts.toArray();
    // v0.15a: const names = drafts.map((d) => d.fields?.fullName).filter(Boolean).sort();
    // v0.15a: expect(names).toEqual(['Ananya Iyer', 'Arjun Reddy', 'James Carter', 'Neha Gupta', 'Sneha Kulkarni']);
    // v0.15a: expect(drafts.every((d) => d.status === 'ready')).toBe(true);
    // v0.15: read sample scans become leads by themselves; the rest wait in Review with a reason
    const { autoSaveReady } = await import('../src/services/autoLead');
    await autoSaveReady();
    const drafts = await db.drafts.toArray();
    expect(drafts.every((d) => d.status === 'ready' && !!d.hold)).toBe(true);
    const leadNames = (await db.leads.toArray()).map((l) => l.fullName);
    const names = [...drafts.map((d) => d.fields?.fullName), ...leadNames].filter((n): n is string => !!n);
    for (const n of ['Ananya Iyer', 'Arjun Reddy', 'James Carter', 'Neha Gupta', 'Sneha Kulkarni']) expect(names).toContain(n);
    expect(await db.voice.where('status').equals('done').count()).toBe(3);
  }, 30000);
});
