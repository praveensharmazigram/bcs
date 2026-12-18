// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14 easiest phone test: builds the web app, opens the dist folder, and explains how to put it online
 * by drag and drop (Netlify Drop). Works on iPhone and Android, any network, no admin rights or cables.
 */
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

const b = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit', shell: true });
if (b.status !== 0) process.exit(b.status ?? 1);

spawn('explorer', [DIST], { detached: true, stdio: 'ignore' }).unref();
spawn('cmd', ['/c', 'start', '', 'https://app.netlify.com/drop'], { detached: true, stdio: 'ignore' }).unref();

console.log(`
=== BCS is built: ${DIST} ===
1) The dist folder and the Netlify Drop page are opening now.
2) Drag the whole dist folder onto the Netlify Drop page.
3) Open the https://….netlify.app link it gives you on your phone.
4) Install: Android Chrome › menu › Install app.  iPhone Safari › Share › Add to Home Screen.
After an update, run this again and drag dist onto the same site (Deploys › drag and drop) to keep the same link.
`);
