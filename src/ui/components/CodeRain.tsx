// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15: falling code behind every screen in the Cipher theme. Drawn on one canvas at about 20 frames a
 * second, faint so text stays easy to read. It stops when the app is hidden and is not drawn at all when
 * the phone asks for less motion. Also starts and stops the theme's background sounds.
 */
import { useEffect, useRef } from 'react';
import { useLook, themeDef } from '../look';
import { setAmbient } from '../ambient';

const CHARS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEF#$%&*+=<>/\\|{}[]BCS';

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
    const size = 15;
    let cols: number[] = [], speeds: number[] = [];
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.ceil(innerWidth / size);
      cols = Array.from({ length: n }, () => Math.random() * -innerHeight / size);
      speeds = Array.from({ length: n }, () => 0.35 + Math.random() * 0.9);
      g.fillStyle = '#000'; g.globalAlpha = 1; g.clearRect(0, 0, innerWidth, innerHeight);
    };
    resize();
    let raf = 0, lastT = 0;
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden || t - lastT < 50) return; // about 20 frames a second
      lastT = t;
      // fade what is there, so each column leaves a trail
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, innerWidth, innerHeight);
      g.globalCompositeOperation = 'source-over';
      g.font = `${size - 2}px ui-monospace, monospace`;
      for (let i = 0; i < cols.length; i++) {
        const y = cols[i] * size;
        const ch = CHARS[Math.floor(Math.random() * CHARS.length)];
        g.fillStyle = Math.random() < 0.06 ? '#e8fff6' : accent;
        g.fillText(ch, i * size, y);
        cols[i] += speeds[i];
        if (y > innerHeight && Math.random() > 0.975) { cols[i] = Math.random() * -20; speeds[i] = 0.35 + Math.random() * 0.9; }
      }
    };
    raf = requestAnimationFrame(frame);
    addEventListener('resize', resize);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
  }, [on]);

  if (!on) return null;
  return <canvas ref={ref} className="code-rain" aria-hidden="true" />;
}
