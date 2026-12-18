// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.9 preview: sample business cards drawn on a canvas, with the text positions the card reader would return.
 * All people, companies, numbers and addresses here are made up.
 */
import type { OcrLine } from '../parse/types';

export interface SampleCard { lines: string[]; back?: string[]; color: string; accent: string }

export const SAMPLE_CARDS: Record<string, SampleCard> = {
  ananya: { color: '#0f3d5e', accent: '#f2b134', lines: ['NORTHWIND LOGISTICS PVT LTD', 'Ananya Iyer', 'Head of Procurement', 'M: +91 98450 12345', 'ananya.iyer@northwindlogistics.in', 'www.northwindlogistics.in', '14 MG Road, Bengaluru 560001'] },
  karan: { color: '#1d1d1f', accent: '#ff5a5f', lines: ['PIXELCRAFT STUDIOS', 'Karan Malhotra', 'Founder & CEO', 'Mobile: +91 99100 55432', 'karan@pixelcraftstudios.in', 'pixelcraftstudios.in'], back: ['PIXELCRAFT STUDIOS', 'Design, video and 3D for brands', 'Plot 22, Sector 44, Gurugram 122003', 'Office: +91 124 456 7890'] },
  james: { color: '#123c2f', accent: '#9be564', lines: ['BLUEOAK SOFTWARE INC.', 'James Carter', 'Regional Sales Manager', 'Tel: +1 415 555 0142', 'james.carter@blueoak-software.com', 'www.blueoak-software.com', 'San Francisco, CA 94105'] },
  sneha: { color: '#2f5d34', accent: '#e8d46b', lines: ['GREENLEAF ORGANICS', 'Sneha Kulkarni', 'Marketing Lead', '+91 98220 77881', 'sneha@greenleaforganics.in', 'www.greenleaforganics.in'] },
  arjun: { color: '#3b1f5c', accent: '#47d1c4', lines: ['QUANTIX ANALYTICS', 'Arjun Reddy', 'Chief Technology Officer', 'M +91 90000 44556', 'arjun.reddy@quantixanalytics.in', 'quantixanalytics.in', 'Hitech City, Hyderabad 500081'] },
  rohit: { color: '#7a1f2b', accent: '#ffd3a1', lines: ['BRIGHTLINE SYSTEMS', 'Rohit Mehra', 'Vice President, Sales', 'M: +91 98111 22334', 'rohit.mehra@brightlinesystems.in', 'www.brightlinesystems.in', 'Connaught Place, New Delhi 110001'] },
  priya: { color: '#8a4b0f', accent: '#ffe9c7', lines: ['SUNRISE HOSPITALITY', 'Priya Sharma', 'Operations Manager', '+91 98765 43210', 'priya.sharma@sunrisehospitality.in', 'sunrisehospitality.in', 'Jaipur, Rajasthan'] },
  lisa: { color: '#0b4f6c', accent: '#b8f2e6', lines: ['HARBOR RETAIL GROUP', 'Lisa Wong', 'Senior Buyer', 'T +65 6123 4567', 'lisa.wong@harborretail.sg', 'harborretail.sg', 'Singapore 049315'] }
};

const W = 1000, H = 600;

function newCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

const toJpeg = (c: HTMLCanvasElement) => new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.9));

/** Draw one card face at (ox, oy) with scale k and return the text lines with their boxes. */
function drawFace(ctx: CanvasRenderingContext2D, card: SampleCard, text: string[], ox: number, oy: number, k: number): OcrLine[] {
  ctx.save();
  ctx.translate(ox, oy); ctx.scale(k, k);
  ctx.fillStyle = '#fbfaf7'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = card.color; ctx.fillRect(0, 0, 26, H);
  ctx.fillStyle = card.accent; ctx.fillRect(26, 0, 10, H);
  ctx.restore();
  const out: OcrLine[] = [];
  let y = 70;
  text.forEach((t, i) => {
    const size = i === 0 ? 40 : i === 1 && text !== card.back ? 50 : 30;
    const weight = i <= 1 ? '700' : '400';
    ctx.font = `${weight} ${size * k}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = i === 0 ? card.color : '#1b1b1b';
    const x = ox + 80 * k;
    const top = oy + y * k;
    ctx.textBaseline = 'top';
    ctx.fillText(t, x, top);
    out.push({ text: t, x, y: top, w: ctx.measureText(t).width, h: size * k, score: 0.97 });
    y += size + (i === 0 ? 34 : 22);
  });
  return out;
}

/** One card photo (front, or back with side 'B'). */
export async function cardPhoto(key: string, side: 'F' | 'B' = 'F'): Promise<{ blob: Blob; lines: OcrLine[] }> {
  const card = SAMPLE_CARDS[key];
  const c = newCanvas(W + 80, H + 80);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5b6470'; ctx.fillRect(0, 0, c.width, c.height);
  const lines = drawFace(ctx, card, side === 'B' && card.back ? card.back : card.lines, 40, 40, 1);
  return { blob: await toJpeg(c), lines };
}

/** Several cards on a table in one photo (batch mode). */
export async function batchPhoto(keys: string[]): Promise<{ blob: Blob; lines: OcrLine[] }> {
  const k = 0.5, cw = W * k, ch = H * k, gap = 90;
  const cols = 2, rows = Math.ceil(keys.length / cols);
  const c = newCanvas(cols * cw + (cols + 1) * gap, rows * ch + (rows + 1) * gap);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6b4f3a'; ctx.fillRect(0, 0, c.width, c.height);
  const lines: OcrLine[] = [];
  keys.forEach((key, i) => {
    const ox = gap + (i % cols) * (cw + gap), oy = gap + Math.floor(i / cols) * (ch + gap);
    lines.push(...drawFace(ctx, SAMPLE_CARDS[key], SAMPLE_CARDS[key].lines, ox, oy, k));
  });
  return { blob: await toJpeg(c), lines };
}

/** A short, quiet tone as a WAV file, standing in for a recorded voice note. */
export function sampleWav(seconds = 3): Blob {
  const rate = 8000, n = rate * seconds;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / 800, (n - i) / 800);
    v.setInt16(44 + i * 2, Math.sin((2 * Math.PI * 330 * i) / rate) * 3000 * env * (0.6 + 0.4 * Math.sin(i / 900)), true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export const SAMPLE_TRANSCRIPTS = [
  'Met them at the expo stall. Interested in a partnership for analytics, warm lead. Budget around 10 lakh, decision this quarter. Follow up next week with a demo.',
  'Quick note: they want pricing for 25 users of the CRM, hot lead, new business. Send the proposal by Friday and call on Monday.',
  'Inka feedback accha tha. They already use our product and want to upsell to the full bundle. Next follow-up on Tuesday.'
];

export const SAMPLE_VCARD = 'BEGIN:VCARD\nVERSION:3.0\nN:Gupta;Neha;;;\nFN:Neha Gupta\nORG:Lotus Fintech Pvt Ltd\nTITLE:Product Manager\nTEL;TYPE=CELL:+91 98989 12121\nEMAIL:neha.gupta@lotusfintech.in\nURL:https://lotusfintech.in\nEND:VCARD';
