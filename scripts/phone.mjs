// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14 phone testing: `npm run phone` (dev, live reload) or `npm run phone:preview` (built app, offline mode).
 * Serves the app over HTTPS on this PC's Wi-Fi address, plus a small HTTP page on :5180 to install the test CA.
 * The phone must be on the same Wi-Fi as this PC.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { ensureCerts, FILES } from './lan-cert.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const preview = process.argv.includes('--preview');
const PORT = preview ? 4173 : 5173;
const CA_PORT = 5180;
const VITE = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

const ips = ensureCerts();
if (!ips.length) console.warn('No Wi-Fi/Ethernet address found: connect this PC to the same Wi-Fi as the phone.');
const ip = ips[0] ?? 'localhost';
const appUrl = `https://${ip}:${PORT}/`;
const caUrl = `http://${ip}:${CA_PORT}/`;

// The CA install page (plain HTTP, because the phone does not trust HTTPS yet)
const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BCS phone test</title><style>body{font:16px system-ui;margin:20px;line-height:1.5}a.b{display:inline-block;padding:12px 18px;background:#05080a;color:#00ff9c;border-radius:10px;text-decoration:none;margin:6px 0}</style>
<h2>BCS phone test</h2>
<p><b>Step 1, one time per phone:</b> install the test certificate.</p>
<p><a class="b" href="/bcs-local-ca.crt">Download test certificate</a></p>
<p><b>Android:</b> Settings › Security (and privacy) › More security settings › Encryption &amp; credentials › Install a certificate › CA certificate › pick <i>bcs-local-ca.crt</i>.</p>
<p><b>iPhone (Safari):</b> tap Allow › Settings › Profile Downloaded › Install. Then Settings › General › About › Certificate Trust Settings › turn on <i>BCS Local Test CA</i>.</p>
<p><b>Step 2:</b> <a class="b" href="${appUrl}">Open BCS</a><br><small>${appUrl}</small></p>
<p><small>Only for testing on your own phone. Remove the certificate when you stop testing.</small></p>`;
http.createServer((req, res) => {
  if (req.url === '/bcs-local-ca.crt') {
    res.writeHead(200, { 'Content-Type': 'application/x-x509-ca-cert', 'Content-Disposition': 'attachment; filename="bcs-local-ca.crt"' });
    res.end(fs.readFileSync(FILES.caCrt));
  } else { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page); }
}).on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error(`\nPort ${CA_PORT} is busy: BCS is probably already running in another terminal. Stop it there with Ctrl+C, then run this again.\n`);
  process.exit(1);
}).listen(CA_PORT, '0.0.0.0');

if (preview) {
  const b = spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit', shell: true });
  if (b.status !== 0) process.exit(b.status ?? 1);
}
const args = [VITE, ...(preview ? ['preview'] : []), '--host', '0.0.0.0', '--port', String(PORT), '--strictPort'];
const vite = spawn(process.execPath, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, BCS_HTTPS: '1' } });
vite.on('exit', (c) => process.exit(c ?? 0));

const qr = (u) => QRCode.toString(u, { type: 'terminal', small: true });
setTimeout(async () => {
  console.log(`\n=== BCS on your phone (same Wi-Fi) ===\n1) First time on a phone, install the test certificate: ${caUrl}\n${await qr(caUrl)}`);
  console.log(`2) Open the app: ${appUrl}\n${await qr(appUrl)}`);
  if (preview) console.log('Built app with offline mode: Add to Home Screen, then try airplane mode.');
  console.log('If Windows Firewall asks, allow Node.js on private networks. Ctrl+C to stop.\n');
}, 2500);
