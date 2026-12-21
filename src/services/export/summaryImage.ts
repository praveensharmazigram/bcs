// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.26: the summary as one picture to share (Card Scanner's summary image): the main numbers as tiles,
 * then each breakdown as short bars. Drawn on the phone in the app's current colours; nothing is uploaded.
 */
import type { Summary } from './summary';
import { APP_VERSION } from '../../version';

const TILES = ['Leads', 'Unique contacts', 'Unique companies', 'Need details'];
const SECTIONS = ['By quality', 'By source type', 'By confidence', 'By opportunity type', 'By event', 'By person', 'By country'];
const BARS = 5; // the top values of each breakdown; the rest are in the Excel summary

/** what the picture shows, apart from the drawing (kept separate so it can be tested) */
export function summaryPicture(s: Summary) {
  const all = s.sections.flatMap((x) => x.items.map((i) => ({ ...i, section: x.section })));
  const tiles = TILES.map((m) => all.find((i) => i.metric === m)).filter((x): x is NonNullable<typeof x> => !!x).map((i) => ({ label: i.metric, value: i.value }));
  const sections = SECTIONS.map((name) => s.sections.find((x) => x.section === name)).filter((x): x is NonNullable<typeof x> => !!x && x.items.length > 0)
    .map((x) => ({ name: x.section.replace(/^By (.)/, (_, c: string) => c.toUpperCase()), items: x.items.slice(0, BARS), max: Math.max(1, ...x.items.map((i) => i.value)) }));
  return { title: 'Lead summary', scope: s.scope, date: new Date(s.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), tiles, sections };
}

/** the app's colours, read from the page so the picture matches the theme */
function colours() {
  const cs = getComputedStyle(document.body);
  const v = (name: string, alt: string) => cs.getPropertyValue(name).trim() || alt;
  return { bg: v('--bg', '#f4f7f9'), text: v('--text', '#0f172a'), muted: v('--muted', '#64748b'), accent: v('--accent', '#2563eb'), card: v('--card-solid', '#ffffff'), line: v('--line', '#e2e8f0') };
}

export async function summaryPng(s: Summary): Promise<Blob> {
  const p = summaryPicture(s);
  const c = colours();
  const W = 1080, pad = 56, scale = 1;
  const rowH = 46, secGap = 34;
  const H = pad * 2 + 150 + 190 + p.sections.reduce((h, x) => h + 54 + x.items.length * rowH + secGap, 0) + 40;
  const cv = document.createElement('canvas');
  cv.width = W * scale; cv.height = H * scale;
  const g = cv.getContext('2d');
  if (!g) throw new Error('drawing is not available');
  const font = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
  g.fillStyle = c.bg; g.fillRect(0, 0, W, H);
  let y = pad;
  g.fillStyle = c.text; g.font = `700 54px ${font}`; g.fillText(p.title, pad, y + 50);
  g.fillStyle = c.muted; g.font = `400 30px ${font}`; g.fillText(`${p.scope} · ${p.date}`, pad, y + 100);
  y += 150;
  // tiles: up to four main numbers in a row
  const tw = (W - pad * 2 - 24 * (p.tiles.length - 1)) / Math.max(1, p.tiles.length);
  p.tiles.forEach((t, i) => {
    const x = pad + i * (tw + 24);
    g.fillStyle = c.card; roundRect(g, x, y, tw, 160, 22); g.fill();
    g.fillStyle = c.text; g.font = `700 58px ${font}`; g.fillText(String(t.value), x + 24, y + 82);
    g.fillStyle = c.muted; g.font = `400 24px ${font}`; wrap(g, t.label, x + 24, y + 122, tw - 40, 28);
  });
  y += 190;
  for (const sec of p.sections) {
    g.fillStyle = c.text; g.font = `700 32px ${font}`; g.fillText(sec.name, pad, y + 34);
    y += 54;
    for (const it of sec.items) {
      const labelW = 330, barX = pad + labelW, barW = W - pad * 2 - labelW - 120;
      g.fillStyle = c.text; g.font = `400 26px ${font}`; g.fillText(fit(g, it.metric, labelW - 16), pad, y + 30);
      g.fillStyle = c.line; roundRect(g, barX, y + 8, barW, 28, 14); g.fill(); // track
      g.fillStyle = c.accent; roundRect(g, barX, y + 8, Math.max(8, (barW * it.value) / sec.max), 28, 14); g.fill();
      g.fillStyle = c.muted; g.font = `600 26px ${font}`; g.fillText(`${it.value}${it.share !== undefined ? ` · ${Math.round(it.share * 100)}%` : ''}`, barX + barW + 14, y + 31);
      y += rowH;
    }
    y += secGap;
  }
  g.fillStyle = c.muted; g.font = `400 22px ${font}`; g.fillText(`Business Card Scanner (BCS) v${APP_VERSION}`, pad, H - pad + 10);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('could not draw the picture'))), 'image/png'));
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
/** cut a label with … so it fits */
function fit(g: CanvasRenderingContext2D, t: string, w: number) {
  if (g.measureText(t).width <= w) return t;
  while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1);
  return t + '…';
}
/** a tile label over two lines at most */
function wrap(g: CanvasRenderingContext2D, t: string, x: number, y: number, w: number, lh: number) {
  const words = t.split(' '); let line = '', n = 0;
  for (const wd of words) {
    const test = line ? line + ' ' + wd : wd;
    if (g.measureText(test).width > w && line) { g.fillText(line, x, y + n * lh); line = wd; n++; } else line = test;
  }
  g.fillText(fit(g, line, w), x, y + n * lh);
}
