// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: falling code behind every screen in the Cipher theme. Drawn on one canvas at about 20 frames a
 * second, faint so text stays easy to read. It stops when the app is hidden and is not drawn at all when
 * the phone asks for less motion. Also starts and stops the theme's background sounds.
 *
 * v0.19: smoother and always changing.
 * - Drawn at the screen's full pixel density (sharp on every phone) and at the screen's own frame rate;
 *   streams move by time, not by jumps, so the fall is smooth.
 * - Each stream has a bright head and a tail that fades; its characters flicker now and then.
 * - Depth: near streams are bigger, brighter and faster, far ones small and faint.
 * - Every 15 s the style changes (katakana, binary, hex, symbols, BCS words). A stream takes the new style when
 *   it starts again at the top, so the change spreads gently across the screen instead of jumping.
 */
import { useEffect, useRef } from 'react';
import { useLook, themeDef } from '../look';
import { setAmbient } from '../ambient';

// v0.15: const CHARS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEF#$%&*+=<>/\\|{}[]BCS';
const STYLES: { name: string; chars: string; speed: number }[] = [
  { name: 'katakana', chars: 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン012345789', speed: 1 },
  { name: 'binary', chars: '0101010110', speed: 1.25 },
  { name: 'hex', chars: '0123456789ABCDEF', speed: 1.1 },
  { name: 'symbols', chars: '#$%&*+=<>/\\|{}[]()@!?;:~^', speed: 0.9 },
  { name: 'bcs', chars: 'BCSLEADSCANCARDNOVA0123456789', speed: 1 }
];
const STYLE_MS = 15000;

interface Stream { x: number; y: number; speed: number; size: number; alpha: number; len: number; glyphs: string[]; style: number }

export default function CodeRain() {
  const look = useLook();
  const on = themeDef().style === 'neon';
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => { setAmbient(on && look.sound === true); }, [on, look.sound]);

  useEffect(() => {
    const cv = ref.current;
    if (!on || !cv || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#00ff9c';
    const pick = (s: number) => STYLES[s].chars[Math.floor(Math.random() * STYLES[s].chars.length)];
    let style = Math.floor(Math.random() * STYLES.length);
    let streams: Stream[] = [];
    let W = 0, H = 0;

    // one stream per lane; a stream is near (big, bright, fast) or far (small, faint, slow)
    const spawn = (x: number, top: boolean): Stream => {
      const near = Math.random() < 0.35;
      const size = near ? 17 + Math.random() * 4 : 11 + Math.random() * 3;
      const len = 8 + Math.floor(Math.random() * 18);
      return {
        x, size, len, style,
        y: top ? -Math.random() * H * 0.6 : Math.random() * H,
        speed: (near ? 70 : 38) * (0.7 + Math.random() * 0.6) * STYLES[style].speed, // pixels a second
        alpha: near ? 0.95 : 0.5,
        glyphs: Array.from({ length: len }, () => pick(style))
      };
    };
    const resize = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1); // full sharpness, up to 3x
      W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const lane = 16;
      streams = Array.from({ length: Math.ceil(W / lane) }, (_, i) => spawn(i * lane + Math.random() * 4, false));
    };
    resize();

    const styleTimer = window.setInterval(() => { style = (style + 1 + Math.floor(Math.random() * (STYLES.length - 1))) % STYLES.length; }, STYLE_MS);
    let raf = 0, last = performance.now();
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (t - last) / 1000); // seconds; capped so a pause does not make a jump
      last = t;
      if (document.hidden) return;
      g.clearRect(0, 0, W, H);
      g.textAlign = 'center';
      for (let s = 0; s < streams.length; s++) {
        const st = streams[s];
        st.y += st.speed * dt;
        if (Math.random() < 0.04) st.glyphs[Math.floor(Math.random() * st.len)] = pick(st.style); // flicker
        g.font = `${st.size}px ui-monospace, "Cascadia Mono", Menlo, monospace`;
        for (let k = 0; k < st.len; k++) {
          const y = st.y - k * st.size;
          if (y < -st.size || y > H + st.size) continue;
          const fade = 1 - k / st.len;
          if (k === 0) { g.globalAlpha = st.alpha; g.fillStyle = '#eafff6'; g.shadowColor = accent; g.shadowBlur = 8; }
          else { g.globalAlpha = st.alpha * fade * fade; g.fillStyle = accent; g.shadowBlur = 0; }
          g.fillText(st.glyphs[k], st.x, y);
        }
        // off the bottom: start again at the top, in the current style
        if (st.y - st.len * st.size > H) streams[s] = spawn(st.x, true);
      }
      g.globalAlpha = 1; g.shadowBlur = 0;
    };
    raf = requestAnimationFrame(frame);
    addEventListener('resize', resize);
    return () => { cancelAnimationFrame(raf); window.clearInterval(styleTimer); removeEventListener('resize', resize); };
  }, [on]);

  if (!on) return null;
  return <canvas ref={ref} className="code-rain" aria-hidden="true" />;
}

// v0.15: the earlier drawing, kept for reference (one size, 20 frames a second, trail made by fading the canvas):
// const size = 15;
// let cols: number[] = [], speeds: number[] = [];
// const resize = () => {
//   const dpr = Math.min(2, window.devicePixelRatio || 1);
//   cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
//   const n = Math.ceil(innerWidth / size);
//   cols = Array.from({ length: n }, () => Math.random() * -innerHeight / size);
//   speeds = Array.from({ length: n }, () => 0.35 + Math.random() * 0.9);
//   g.fillStyle = '#000'; g.globalAlpha = 1; g.clearRect(0, 0, innerWidth, innerHeight);
// };
// resize();
// let raf = 0, lastT = 0;
// const frame = (t: number) => {
//   raf = requestAnimationFrame(frame);
//   if (document.hidden || t - lastT < 50) return; // about 20 frames a second
//   lastT = t;
//   // fade what is there, so each column leaves a trail
//   g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, innerWidth, innerHeight);
//   g.globalCompositeOperation = 'source-over';
//   g.font = `${size - 2}px ui-monospace, monospace`;
//   for (let i = 0; i < cols.length; i++) {
//     const y = cols[i] * size;
//     const ch = CHARS[Math.floor(Math.random() * CHARS.length)];
//     g.fillStyle = Math.random() < 0.06 ? '#e8fff6' : accent;
//     g.fillText(ch, i * size, y);
//     cols[i] += speeds[i];
//     if (y > innerHeight && Math.random() > 0.975) { cols[i] = Math.random() * -20; speeds[i] = 0.35 + Math.random() * 0.9; }
//   }
// };
