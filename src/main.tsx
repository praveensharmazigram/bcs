// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
// v0.14: catch the browser's install offer before the first screen
import './services/install';
import App from './App';
// v0.15: Inter, the font of zigram.tech, bundled so it works offline (latin only, variable weight)
import '@fontsource-variable/inter/index.css';
import './ui/styles.css';
// v0.10: the hacker theme (dark and light) on top of the base styles, applied before the first screen
import './ui/theme.css';
// v0.11: new app structure
import './ui/shell.css';
// v0.12: the clean Light and Dark themes
import './ui/plain.css';
import './ui/look';
// v0.14: online pill, toasts, install, backup and reports
import './ui/v14.css';
import { ensureSetup } from './services/settings';
// v0.10: import { requestPersistentStorage } from './db/schema';
import { requestPersistentStorage, db } from './db/schema';
import { inDemoMode } from './demo/mode';
import { resumeQueue } from './services/scanQueue';
import { runTranscribe } from './services/transcribeQueue';
import { startBackupWatch } from './services/backup';
import { startAlerts } from './services/alerts';
import { onSampleData } from './demo/mode';
// v0.34: import { rememberRegistration } from './services/update';
import { rememberRegistration, autoUpdate } from './services/update';
import UpdateBar from './ui/components/UpdateBar'; // v0.35

// v0.14: registerSW({ immediate: true });
// v0.15: an installed app can stay open for days, so look for a new version whenever it comes back on screen and every 30 minutes
registerSW({
  immediate: true,
  onRegisteredSW(_url: string, reg: ServiceWorkerRegistration | undefined) {
    rememberRegistration(reg); // v0.19: for "Check for update" in Setup
    if (!reg) return;
    // v0.34: const check = () => { if (navigator.onLine) void reg.update().catch(() => undefined); };
    // v0.35: compare with the live version and switch to it by itself (also right now, as the app opens)
    const check = () => { void autoUpdate(); };
    check();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    window.setInterval(check, 30 * 60 * 1000);
  }
});
// v0.1: ensureSetup().then(() => requestPersistentStorage());
// v0.2: ensureSetup().then(() => { void requestPersistentStorage(); void resumeQueue(); });
// v0.10: ensureSetup().then(() => { void requestPersistentStorage(); void resumeQueue(); void runTranscribe(); });
// v0.11: in demo mode the separate sample database is filled once, the first time it opens
async function start() {
  if (inDemoMode() && !(await db.leads.count())) {
    const { seedDemo } = await import('./demo/seed');
    await seedDemo({ scans: false }).catch(() => undefined);
  }
  await ensureSetup();
  void requestPersistentStorage(); void resumeQueue(); void runTranscribe();
  // v0.14: backup reminders and notifications (not on sample data, so the preview and tour stay quiet)
  if (!onSampleData()) { startBackupWatch(); startAlerts(); }
}
void start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* v0.35 */}
    <UpdateBar />
    <App />
  </StrictMode>
);

// v0.14: the opening screen in index.html stays at least 1.1 s (so its animation reads), then fades out
const splash = document.getElementById('splash');
// v0.15: wait for the next frame first, so the time counts from when the splash was really on screen
if (splash) requestAnimationFrame(() => {
  const shownAt = (window as unknown as { __bcsSplashAt?: number }).__bcsSplashAt ?? Date.now();
  // v0.14: window.setTimeout(() => { splash.classList.add('out'); window.setTimeout(() => splash.remove(), 420); }, Math.max(0, 1100 - (Date.now() - shownAt)));
  // v0.15: about 2 s, so the whole animation plays and the bar fills, then a 0.5 s fade
  window.setTimeout(() => { splash.classList.add('out'); window.setTimeout(() => splash.remove(), 520); }, Math.max(0, 2000 - (Date.now() - shownAt)));
});
