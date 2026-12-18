// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/** v0.14: draws the toasts from ui/toast.ts at the top of the screen. */
import { useToasts, closeToast } from '../toast';

export default function Toasts() {
  const list = useToasts();
  if (!list.length) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={'toast ' + (t.tone ?? 'info')}>
          <div className="toast-row">
            <span className="toast-ic" aria-hidden="true">{t.tone === 'ok' ? '✓' : t.tone === 'warn' ? '!' : 'i'}</span>
            <span className="grow">{t.text}</span>
            {t.action && <button className="link" onClick={() => { t.action!.run(); closeToast(t.id); }}>{t.action.label}</button>}
            <button className="toast-x" aria-label="Close" onClick={() => closeToast(t.id)}>×</button>
          </div>
          {t.progress !== undefined && (
            <div className={'toast-bar' + (t.progress === 'busy' ? ' busy' : '')}><span style={t.progress === 'busy' ? undefined : { width: Math.round(t.progress * 100) + '%' }} /></div>
          )}
        </div>
      ))}
    </div>
  );
}
