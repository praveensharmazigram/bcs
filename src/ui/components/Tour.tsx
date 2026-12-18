// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: the guided demo tour panel. Opens each step's screen, outlines the part it talks about and lets Bit
 * explain it. Back, Next and Exit; the last step's button ends the tour.
 */
import { useEffect } from 'react';
import { TOUR, useTourStep, moveTour, endTour } from '../tour';
import { go } from '../router';
import { Face } from './Buddy';
import { speak, hush } from '../speech';
import { useLook } from '../look';

export default function Tour() {
  const n = useTourStep();
  const look = useLook();
  const s = n >= 0 ? TOUR[n] : null;

  useEffect(() => {
    if (!s) return;
    let gone = false, el: Element | null = null;
    const t0 = window.setTimeout(async () => {
      const r = typeof s.route === 'string' ? s.route : await s.route();
      if (gone) return;
      go(r);
      speak(s.text);
      window.setTimeout(() => {
        if (gone || !s.target) return;
        el = document.querySelector(s.target);
        el?.classList.add('tour-hl');
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 380);
    }, 60);
    return () => { gone = true; window.clearTimeout(t0); el?.classList.remove('tour-hl'); document.querySelectorAll('.tour-hl').forEach((e) => e.classList.remove('tour-hl')); };
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => hush(), []);
  if (!s) return null;
  const last = n === TOUR.length - 1;
  return (
    <div className="tour" role="dialog" aria-label={'Demo tour, step ' + (n + 1) + ' of ' + TOUR.length}>
      <div className="tour-top">
        <Face mood={last ? 'party' : 'happy'} />
        <div className="grow">
          <span className="path">demo tour · {n + 1}/{TOUR.length}</span>
          <b className="tour-title">{look.fun && last ? '🎉 ' : ''}{s.title}</b>
        </div>
        <button className="bs-x" aria-label="Exit the tour" onClick={() => { hush(); endTour(); }}>×</button>
      </div>
      <p className="tour-text">{s.text}</p>
      <div className="tour-dots" aria-hidden="true">{TOUR.map((_, i) => <span key={i} className={i === n ? 'on' : i < n ? 'done' : ''} />)}</div>
      <div className="tour-btns">
        <button className="btn" disabled={n === 0} onClick={() => moveTour(-1)}>Back</button>
        {last
          ? <button className="btn primary" onClick={() => { hush(); endTour(); }}>Finish</button>
          : <button className="btn primary" onClick={() => moveTour(1)}>Next</button>}
      </div>
    </div>
  );
}
