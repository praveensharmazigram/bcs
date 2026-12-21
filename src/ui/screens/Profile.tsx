// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11 Profile: who uses this phone. The name is written on every lead, note, voice note and card photo you add
 * or change (Created By / Updated By in exports and the lead's History tab), so a team can see who did what.
 * Email, phone and role stay on this phone; they are not sent to linked phones.
 */
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { getSettings, saveSettings, actor } from '../../services/settings';
import type { Settings } from '../../db/types';
import { go } from '../router';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';
import { ResetSheet, type ResetKind } from '../components/ResetPanel';
import { squarePhoto } from '../../utils/image';

/** v0.17: optional profile photo: tap the badge to pick one (camera or gallery); saved at once, on this phone only */
// v0.17: function PhotoPicker({ s, onChange }
// v0.20: exported so the Welcome screen can offer the same optional photo
export function PhotoPicker({ s, onChange }: { s: Settings; onChange: (photo?: string) => void }) {
  const [busy, setBusy] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try { const photo = await squarePhoto(file); await saveSettings({ userPhoto: photo }); onChange(photo); }
    catch { alert('That picture could not be opened. Try another one.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="photo-pick">
      <label className="photo-btn" aria-label={s.userPhoto ? 'Change profile photo' : 'Add profile photo (optional)'}>
        {/* v0.32: <Avatar id={s.deviceCode} name={s.userName || s.deviceName} size={60} photo={s.userPhoto} /> */}
        {/* v0.33: round, like a usual profile photo; a person shape until there is a photo or a name */}
        {s.userPhoto || (s.userName || s.deviceName)?.trim() ? <Avatar id={s.deviceCode} name={s.userName || s.deviceName} size={60} photo={s.userPhoto} /> : <span className="avatar photo-empty" style={{ width: 60, height: 60 }}><Icon name="person" size={28} /></span>}
        <span className="photo-badge" aria-hidden="true">{busy ? '…' : <Icon name="camera" size={13} />}</span>
        <input type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {/* v0.20: type="button" so it never submits the Welcome form */}
      {s.userPhoto && <button type="button" className="link small" onClick={async () => { await saveSettings({ userPhoto: undefined }); onChange(undefined); }}>Remove photo</button>}
    </div>
  );
}

export default function Profile() {
  const [s, setS] = useState<Settings>();
  const [saved, setSaved] = useState(false);
  const [remove, setRemove] = useState<ResetKind | null>(null);
  useEffect(() => { void getSettings().then(setS); }, []);
  const me = s ? actor(s) : '';
  const mine = useLiveQuery(async () => {
    if (!me) return { added: 0, changed: 0, notes: 0, cards: 0, voice: 0 };
    const leads = await db.leads.where('deleted').equals(0).toArray();
    return {
      added: leads.filter((l) => l.createdBy === me).length,
      changed: leads.filter((l) => l.updatedBy === me && l.createdBy !== me).length,
      notes: await db.notes.filter((n) => n.createdBy === me).count(),
      // v0.17: cards: await db.cards.filter((c) => c.createdBy === me).count(),
      // v0.17: voice: await db.voice.filter((v) => v.createdBy === me).count()
      // v0.20: deleted ones are not counted
      cards: await db.cards.filter((c) => c.createdBy === me && !c.deleted).count(),
      voice: await db.voice.filter((v) => v.createdBy === me && !v.deleted).count()
    };
  }, [me], { added: 0, changed: 0, notes: 0, cards: 0, voice: 0 });
  if (!s) return <div className="screen"><p className="muted mono">&gt; loading profile…</p></div>;

  const up = (patch: Partial<Settings>) => { setS({ ...s, ...patch }); setSaved(false); };
  const field = (k: keyof Settings, label: string, type = 'text', hint?: string) => (
    <label className="field"><span>{label}{hint && <small> · {hint}</small>}</span>
      <input type={type} value={String(s[k] ?? '')} onChange={(e) => up({ [k]: e.target.value } as Partial<Settings>)} /></label>
  );

  return (
    <div className="screen">
      <button className="link back" onClick={() => go('more')}>‹ Menu</button>
      <p className="path">bcs://profile</p>
      <h1>Profile</h1>

      <section className="hero-card">
        <div className="hc-top">
          {/* v0.16: <Avatar id={s.deviceCode} name={s.userName || s.deviceName} size={60} /> */}
          <PhotoPicker s={s} onChange={(userPhoto) => setS({ ...s, userPhoto })} />
          <div className="grow">
            <h3 className="hc-name">{s.userName || 'Add your name'}</h3>
            <p className="hc-sub">{[s.userRole, s.userTeam || s.orgName].filter(Boolean).join(' · ') || 'Your role and team'}</p>
            <p className="hc-by mono">{s.deviceName || 'this phone'} · {s.deviceCode}</p>
          </div>
        </div>
      </section>

      <div className="stats three">
        <div className="stat"><b className="stat-n">{mine.added}</b><span className="stat-l">Leads you added</span></div>
        <div className="stat"><b className="stat-n">{mine.changed}</b><span className="stat-l">Others' leads you updated</span></div>
        <div className="stat"><b className="stat-n">{mine.notes + mine.voice + mine.cards}</b><span className="stat-l">Notes, voice and cards</span></div>
      </div>

      <div className="group">
        <h3 className="gh">About you</h3>
        {field('userName', 'Name', 'text', 'shown on everything you add or change')}
        {field('userEmail', 'Email', 'email')}
        {field('userPhone', 'Phone', 'tel')}
        {field('userRole', 'Role', 'text', 'for example Sales Manager')}
        {field('userTeam', 'Team', 'text', 'for example North region')}
        {field('deviceName', 'Phone name', 'text', 'how teammates see this phone')}
      </div>
      <p className="muted small"><Icon name="team" size={14} className="inline-ic" /> Your name travels with your leads to linked phones, so everyone sees who added or changed what. Email, phone, role and team stay on this phone.</p>
      <button className="btn primary wide" onClick={async () => { await saveSettings({ userName: s.userName.trim(), userEmail: s.userEmail?.trim(), userPhone: s.userPhone?.trim(), userRole: s.userRole?.trim(), userTeam: s.userTeam?.trim(), deviceName: s.deviceName.trim() }); setSaved(true); }}>
        {saved ? 'Saved ✓' : 'Save profile'}
      </button>
      {/* v0.15: delete the profile (leads stay), or start BCS fresh on this phone */}
      <div className="group">
        <h3 className="gh">Remove</h3>
        <div className="btn-col">
          <button className="btn wide" onClick={() => setRemove('profile')}><Icon name="trash" size={18} /> Delete profile</button>
          <button className="btn wide" onClick={() => setRemove('everything')}><Icon name="x" size={18} /> Delete profile and all data</button>
        </div>
      </div>
      <ResetSheet kind={remove} onClose={() => setRemove(null)} />
    </div>
  );
}
