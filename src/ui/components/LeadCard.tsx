// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: one lead as a rich card. Swipe it left to show Call, Email and Note; tap to open; press and hold
 * (or use Select) to pick leads for export. Works with touch, a mouse or a pen.
 */
import { useRef, useState } from 'react';
import type { Lead } from '../../db/types';
import Avatar, { ago } from './Avatar';
import Icon from './Icon';
import { QualityBadge } from './Badge';
import { go } from '../router';

const OPEN = -192;

export default function LeadCard({ l, cards, selecting, selected, onSelect, onHold }: {
  l: Lead; cards: number; selecting: boolean; selected: boolean; onSelect: () => void; onHold: () => void;
}) {
  const [dx, setDx] = useState(0);
  const [drag, setDrag] = useState(false);
  const st = useRef<{ x: number; y: number; base: number; moved: boolean; axis: '' | 'x' | 'y'; hold?: number } | null>(null);
  const phone = l.phones[0];
  const email = l.emails[0]?.value;
  const open = () => go('lead/' + encodeURIComponent(l.leadId));

  function down(e: React.PointerEvent) {
    st.current = { x: e.clientX, y: e.clientY, base: dx, moved: false, axis: '' };
    st.current.hold = window.setTimeout(() => { if (st.current && !st.current.moved) { st.current.moved = true; onHold(); } }, 550);
  }
  function move(e: React.PointerEvent) {
    const s = st.current; if (!s) return;
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (!s.axis && (Math.abs(mx) > 8 || Math.abs(my) > 8)) { s.axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'; window.clearTimeout(s.hold); }
    if (s.axis !== 'x' || selecting) return;
    s.moved = true; setDrag(true);
    setDx(Math.max(OPEN - 24, Math.min(0, s.base + mx)));
  }
  function up() {
    const s = st.current; st.current = null; if (!s) return;
    window.clearTimeout(s.hold); setDrag(false);
    if (s.axis === 'x') setDx((d) => (d < OPEN / 2.5 ? OPEN : 0));
    else if (!s.moved && s.axis === '') {
      if (selecting) onSelect();
      else if (dx) setDx(0);
      else open();
    }
  }

  return (
    <div className={'lc-wrap' + (selected ? ' sel' : '')}>
      <div className="lc-actions" aria-hidden={dx === 0}>
        {phone ? <a className="lc-act call" href={'tel:' + phone.e164}><Icon name="phone" /><span>Call</span></a> : <span className="lc-act off"><Icon name="phone" /><span>No phone</span></span>}
        {email ? <a className="lc-act mail" href={'mailto:' + email}><Icon name="mail" /><span>Email</span></a> : <span className="lc-act off"><Icon name="mail" /><span>No email</span></span>}
        <button className="lc-act note" onClick={() => go('lead/' + encodeURIComponent(l.leadId) + '/notes/add')}><Icon name="note" /><span>Note</span></button>
      </div>
      <div className={'lc' + (drag ? ' drag' : '')} style={{ transform: `translateX(${dx}px)` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { st.current = null; setDrag(false); }}
        role="button" tabIndex={0} aria-label={'Open ' + (l.fullName || l.leadId)}
        onKeyDown={(e) => { if (e.key === 'Enter') (selecting ? onSelect() : open()); }}>
        {selecting && <span className={'lc-check' + (selected ? ' on' : '')}>{selected ? <Icon name="check" size={16} /> : null}</span>}
        <Avatar id={l.leadId} name={l.fullName} company={l.company} />
        <div className="lc-body">
          <div className="lc-1"><b>{l.fullName || '(no name)'}</b><QualityBadge v={l.leadQuality} /></div>
          <div className="lc-2">{[l.title, l.company].filter(Boolean).join(' · ') || <span className="muted">No company</span>}</div>
          <div className="lc-chips">
            {l.opportunityType && <span className="tag">{l.opportunityType}</span>}
            {l.status && <span className="tag dim">{l.status}</span>}
            {l.missingFields.length > 0 && <span className="tag warn">needs info</span>}
            {cards > 0 && <span className="tag dim"><Icon name="cards" size={12} /> {cards}</span>}
          </div>
          <div className="lc-3 mono">{l.leadId} · {ago(l.updatedAt)}</div>
        </div>
        {!selecting && <Icon name="chevron" size={18} className="lc-go" />}
      </div>
    </div>
  );
}
