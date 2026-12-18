// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.14 phone testing: makes a local certificate authority (once) and an HTTPS certificate for this PC's
 * Wi-Fi addresses, so a phone on the same Wi-Fi can open the app over HTTPS (camera, mic and offline need it).
 * Files go to .cert/ (never committed). The phone trusts .cert/bcs-local-ca.crt once.
 */
import forge from 'node-forge';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CERT_DIR = path.join(ROOT, '.cert');
export const FILES = {
  caCrt: path.join(CERT_DIR, 'bcs-local-ca.crt'),
  caKey: path.join(CERT_DIR, 'bcs-local-ca.key'),
  crt: path.join(CERT_DIR, 'server.crt'),
  key: path.join(CERT_DIR, 'server.key'),
  hosts: path.join(CERT_DIR, 'server-hosts.json')
};

/** IPv4 addresses of this PC on local networks (Wi-Fi / Ethernet) */
export function lanIps() {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) ips.push(a.address);
  }
  return ips;
}

const serial = () => '01' + forge.util.bytesToHex(forge.random.getBytesSync(15));
const years = (n) => { const d = new Date(); d.setFullYear(d.getFullYear() + n); return d; };
const days = (n) => new Date(Date.now() + n * 86400000);

function makeCa() {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = serial();
  cert.validity.notBefore = days(-1);
  cert.validity.notAfter = years(10);
  const attrs = [{ name: 'commonName', value: 'BCS Local Test CA' }, { name: 'organizationName', value: 'BCS (Praveen Sharma)' }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: 'basicConstraints', cA: true, critical: true },
    { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true },
    { name: 'subjectKeyIdentifier' }
  ]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  fs.writeFileSync(FILES.caCrt, forge.pki.certificateToPem(cert));
  fs.writeFileSync(FILES.caKey, forge.pki.privateKeyToPem(keys.privateKey));
}

function makeServer(hosts) {
  const ca = forge.pki.certificateFromPem(fs.readFileSync(FILES.caCrt, 'utf8'));
  const caKey = forge.pki.privateKeyFromPem(fs.readFileSync(FILES.caKey, 'utf8'));
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = serial();
  cert.validity.notBefore = days(-1);
  cert.validity.notAfter = days(825); // iPhone rejects server certificates valid for longer
  cert.setSubject([{ name: 'commonName', value: 'BCS local test server' }]);
  cert.setIssuer(ca.subject.attributes);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
    { name: 'extKeyUsage', serverAuth: true },
    { name: 'subjectAltName', altNames: hosts.map((h) => (/^\d+\.\d+\.\d+\.\d+$/.test(h) ? { type: 7, ip: h } : { type: 2, value: h })) }
  ]);
  cert.sign(caKey, forge.md.sha256.create());
  fs.writeFileSync(FILES.crt, forge.pki.certificateToPem(cert));
  fs.writeFileSync(FILES.key, forge.pki.privateKeyToPem(keys.privateKey));
  fs.writeFileSync(FILES.hosts, JSON.stringify(hosts));
}

/** Makes sure the CA and a server certificate for the current addresses exist; returns the LAN IPs */
export function ensureCerts() {
  fs.mkdirSync(CERT_DIR, { recursive: true });
  if (!fs.existsSync(FILES.caCrt) || !fs.existsSync(FILES.caKey)) { console.log('Making the local test CA (one time)…'); makeCa(); }
  const ips = lanIps();
  const hosts = ['localhost', '127.0.0.1', ...ips];
  let old = [];
  try { old = JSON.parse(fs.readFileSync(FILES.hosts, 'utf8')); } catch { /* first run */ }
  const expired = fs.existsSync(FILES.crt) && new Date(forge.pki.certificateFromPem(fs.readFileSync(FILES.crt, 'utf8')).validity.notAfter) < days(7);
  if (!fs.existsSync(FILES.crt) || expired || hosts.some((h) => !old.includes(h))) { console.log('Making the HTTPS certificate for', hosts.join(', ')); makeServer(hosts); }
  return ips;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) ensureCerts();
