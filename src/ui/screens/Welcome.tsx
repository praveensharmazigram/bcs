// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.15 Welcome: the first screen on a new phone. Name and email are required before the app opens,
 * because the name is written on every lead you add or change. Both can be changed later in Setup › Profile.
 */
import { useState } from 'react';
import { saveSettings } from '../../services/settings';
import type { Settings } from '../../db/types';
import { InstallCard } from '../components/Safety';
import { PhotoPicker } from './Profile'; // v0.20

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Welcome({ s }: { s: Settings | null }) {
  const [name, setName] = useState(s?.userName ?? '');
  const [email, setEmail] = useState(s?.userEmail ?? '');
  const [tried, setTried] = useState(false);
  const [photo, setPhoto] = useState<string | undefined>(s?.userPhoto); // v0.20
  const nameErr = !name.trim() ? 'Please enter your name.' : '';
  const emailErr = !email.trim() ? 'Please enter your email.' : !EMAIL.test(email.trim()) ? 'This does not look like an email address.' : '';

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameErr || emailErr) return;
    // the App screen opens by itself once the profile is saved
    await saveSettings({ userName: name.trim(), userEmail: email.trim() });
  };

  return (
    <div className="app welcome">
      {/* v0.15: the same install panel as Home, on top, so the app can be installed before first use (outside the form so its buttons do not submit it) */}
      <div className="welcome-install"><InstallCard /></div>
      <form className="screen welcome-card" onSubmit={start} noValidate>
        {/* v0.32: <span className="install-logo welcome-logo" aria-hidden="true">B</span> */}
        {/* v0.32: <h1>Welcome to BCS</h1> */}
        {/* v0.32: <p className="muted">Tell us who you are. Your name goes on every lead you add or change, so your team can see who did what.</p> */}
        {/* v0.33: logo and title on one row, a shorter line under it, so the screen fits a phone without scrolling */}
        <div className="welcome-head">
          <span className="install-logo welcome-logo" aria-hidden="true">B</span>
          <h1 className="grow">Welcome to BCS</h1>
        </div>
        <p className="muted small">Your name goes on every lead you add, so your team sees who did what.</p>
        {/* v0.33: the optional photo sits before the Name box, on the same row (owner) */}
        <div className="welcome-namerow">
          {/* v0.20: optional profile photo, same picker as Setup › Profile */}
          <div className="welcome-photo">
            <PhotoPicker s={{ ...(s ?? {}), userName: name, userPhoto: photo } as Settings} onChange={setPhoto} />
            {/* v0.32: <small className="muted">Photo · optional</small> */}
            <small className="muted">{photo ? 'Your photo' : 'Add photo'}</small>
          </div>
        <label className="field grow"><span>Name <small>· required</small></span>
          {/* v0.32: <input autoFocus ...> opened the phone keyboard at once and hid half the screen */}
          <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameErr} />
          {tried && nameErr && <small className="field-err">{nameErr}</small>}
        </label>
        </div>
        <label className="field"><span>Email <small>· required</small></span>
          <input type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={tried && !!emailErr} />
          {tried && emailErr && <small className="field-err">{emailErr}</small>}
        </label>
        <button className="btn primary wide" type="submit">Continue</button>
        {/* v0.32: <p className="small muted">Stays on this phone. You can change it later in Setup › Profile.</p> */}
        <p className="small muted">Stays on this phone. Change it later in Setup › Profile.</p>
      </form>
    </div>
  );
}
