// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/** v0.11: a round badge with a lead's initials, tinted from its Lead ID so each lead keeps the same colour. */
export function hueOf(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}
export function initials(name?: string, company?: string) {
  const src = (name || company || '?').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
// v0.11: export default function Avatar({ id, name, company, size = 44 }: { id: string; name?: string; company?: string; size?: number }) {
// v0.17: an optional photo replaces the initials
export default function Avatar({ id, name, company, size = 44, photo }: { id: string; name?: string; company?: string; size?: number; photo?: string }) {
  if (photo) return <img className="avatar avatar-photo" src={photo} alt="" width={size} height={size} style={{ width: size, height: size }} />;
  return (
    <span className="avatar" style={{ ['--h' as string]: hueOf(id), width: size, height: size, fontSize: Math.round(size * 0.36) }} aria-hidden="true">
      {initials(name, company)}
    </span>
  );
}

/** "just now", "5m ago", "3h ago", "2d ago", then the date. */
export function ago(t: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  if (s < 86400 * 7) return Math.floor(s / 86400) + 'd ago';
  return new Date(t).toLocaleDateString();
}
