// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: a bottom sheet that slides up over the screen, for quick edits and choices without leaving the page.
 * Tap the dimmed backdrop, the handle or × to close it.
 */
import { useEffect, type ReactNode } from 'react';

export default function Sheet({ open, title, onClose, children }: { open: boolean; title?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="bs-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bs" role="dialog" aria-modal="true" aria-label={title}>
        <button className="bs-handle" aria-label="Close" onClick={onClose} />
        {title && <div className="bs-head"><h3>{title}</h3><button className="bs-x" aria-label="Close" onClick={onClose}>×</button></div>}
        <div className="bs-body">{children}</div>
      </div>
    </div>
  );
}
