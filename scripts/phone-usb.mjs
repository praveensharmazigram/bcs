// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14 phone testing over a USB cable (Android): `npm run phone:usb` (dev, live reload) or
 * `npm run phone:usb:preview` (built app, offline mode). Needs no Wi-Fi, no firewall change and no certificate:
 * adb forwards the phone's localhost to this PC, and browsers treat localhost as secure (camera, mic, offline).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const preview = process.argv.includes('--preview');
const PORT = preview ? 4173 : 5173;
const VITE = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const TOOLS = path.join(ROOT, 'tools');
const LOCAL_ADB = path.join(TOOLS, 'platform-tools', 'adb.exe');
const ZIP_NAME = 'platform-tools-latest-windows.zip';
const ZIP_URL = 'https://dl.google.com/android/repository/' + ZIP_NAME;

/** Finds adb: in tools/, in an Android Studio SDK, or on PATH. Unpacks the zip from Downloads if it is there. */
function findAdb() {
  const sdk = path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk', 'platform-tools', 'adb.exe');
  for (const p of [LOCAL_ADB, sdk]) if (fs.existsSync(p)) return p;
  if (spawnSync('adb', ['version'], { stdio: 'ignore', shell: true }).status === 0) return 'adb';

  const zip = path.join(os.homedir(), 'Downloads', ZIP_NAME);
  if (fs.existsSync(zip)) {
    console.log('Unpacking the Android tools from Downloads…');
    fs.mkdirSync(TOOLS, { recursive: true });
    const r = spawnSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${TOOLS}' -Force`], { stdio: 'inherit' });
    if (r.status === 0 && fs.existsSync(LOCAL_ADB)) return LOCAL_ADB;
  }
  return null;
}

const adb = findAdb();
if (!adb) {
  console.log(`\nThe Android tools (adb) are needed once.\n1) Download this file in your browser (it saves to Downloads):\n   ${ZIP_URL}\n2) Run this command again. It unpacks the file by itself.\n`);
  process.exit(1);
}
const run = (...a) => spawnSync(adb, a, { encoding: 'utf8' });

if (preview) {
  const b = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit', shell: true });
  if (b.status !== 0) process.exit(b.status ?? 1);
}
// Only this PC listens (127.0.0.1), so Windows Firewall is never involved
const vite = spawn(process.execPath, [VITE, ...(preview ? ['preview'] : []), '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'inherit' });
vite.on('exit', (c) => process.exit(c ?? 0));

const url = `http://localhost:${PORT}/`;
let linked = '';
let told = '';
function tell(state, text) { if (told !== state) { told = state; console.log(text); } }

// Checks the cable every 2 s, so unplugging and plugging back in just works
function check() {
  const list = run('devices').stdout ?? '';
  const ready = list.split(/\r?\n/).slice(1).find((l) => /\tdevice$/.test(l));
  if (/\tunauthorized/.test(list)) return tell('auth', '\nOn the phone, tap "Allow" on the "Allow USB debugging?" message (tick "Always allow").');
  if (!ready) { linked = ''; return tell('none', `\nWaiting for the phone…\n- Plug it in with a USB cable that carries data.\n- On the phone: Settings › About phone › tap "Build number" 7 times, then Settings › System › Developer options › turn on "USB debugging".`); }
  const id = ready.split('\t')[0];
  if (linked === id) return;
  const r = run('-s', id, 'reverse', `tcp:${PORT}`, `tcp:${PORT}`);
  if (r.status !== 0) return tell('fail', `\nCould not link the phone: ${(r.stderr || r.stdout).trim()}`);
  linked = id;
  told = 'ok';
  console.log(`\n=== BCS on your phone (USB) ===\nOpen Chrome on the phone and go to: ${url}`);
  if (preview) console.log('Built app with offline mode: Chrome menu › Install app, then try airplane mode.');
  console.log('Keep the cable in while testing. Ctrl+C here to stop.\n');
}
setTimeout(check, 1500);
setInterval(check, 2000);
process.on('SIGINT', () => { run('reverse', '--remove-all'); process.exit(0); });
