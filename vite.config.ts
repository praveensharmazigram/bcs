import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
// v0.9: import { readdirSync, rmSync } from 'node:fs';
// v0.19: import { readdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { readdirSync, rmSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// v0.7: the ONNX Runtime files are served from public/ort and public/ort-tf at run time, so the copies that
// the bundler emits next to the scripts are never loaded. Removing them saves about 50 MB in every build and APK.
// v0.9: `npm run build:demo` (vite build --mode demo) makes the preview: sample data, no service worker, no model files
const DEMO_BUILD = process.argv.join(' ').includes('--mode demo');
const OUT_DIR = DEMO_BUILD ? 'dist-demo' : 'dist';

const dropUnusedOrtWasm = {
  name: 'bcs-drop-unused-ort-wasm',
  apply: 'build' as const,
  closeBundle() {
    // v0.8: const dir = join(process.cwd(), 'dist', 'assets');
    const dir = join(process.cwd(), OUT_DIR, 'assets');
    try { for (const f of readdirSync(dir)) if (/^ort-wasm.*\.wasm$/.test(f)) rmSync(join(dir, f)); } catch { /* no build folder */ }
  }
};

// base: './' keeps paths relative so the build works under any sub-folder on a web host and inside Capacitor.
/** v0.9: the preview starts from src/demo/main.ts, which loads sample data before the app. */
const demoEntry = {
  name: 'bcs-demo-entry',
  // 'pre' so the swap happens before Vite reads the entry script
  transformIndexHtml: { order: 'pre' as const, handler: (html: string) => html
    // v0.9: .replace('/src/main.tsx', '/src/demo/main.ts')
    .replace('/src/main.tsx', '/src/demo/main.tsx')
    // v0.10: .replace('<title>Business Card Scanner (BCS)</title>', '<title>BCS preview v0.10</title>\n  <meta name="description" content="A clickable preview of Business Card Scanner (BCS), a mobile app that captures sales leads from business cards, QR codes, notes and voice notes. Browse sample leads, scan sample cards, add notes, find duplicates and see CSV, Excel and Zoho CRM exports. A dark or light neon terminal look with Bit, a friendly robot helper. Lead capture app, card scanner, mini CRM." />') }
    // v0.11: .replace('<title>Business Card Scanner (BCS)</title>', '<title>BCS preview v0.11</title>\n  <meta name="description" content="A clickable preview of Business Card Scanner (BCS), a mobile app that captures sales leads from business cards, QR codes, notes and voice notes. A home dashboard, swipeable lead cards, a big scan button, a guided demo tour, a help guide and Bit, a friendly robot helper who talks. Find duplicates and see CSV, Excel and Zoho CRM exports. Lead capture app, card scanner, mini CRM." />') }
    // v0.12: .replace('<title>Business Card Scanner (BCS)</title>', '<title>BCS preview v0.12</title>\n  <meta name="description" content="A clickable preview of Business Card Scanner (BCS), a mobile app that captures sales leads from business cards, QR codes, notes and voice notes. A home dashboard, swipeable lead cards, a big scan button, a guided demo tour, a help guide, three themes (Light, Dark and Neon Grid) and Bit, a friendly robot helper who talks. Find duplicates and see CSV, Excel and Zoho CRM exports. Lead capture app, card scanner, mini CRM." />') }
    // v0.13: .replace('<title>Business Card Scanner (BCS)</title>', '<title>BCS preview v0.13</title>\n  <meta name="description" content="A clickable preview of Business Card Scanner (BCS), a mobile app that captures sales leads from business cards, QR codes, notes and voice notes. A home dashboard, swipeable lead cards, a big scan button, a guided demo tour, a help guide, three themes (Neon Grid, Dark and Light) with a theme switch on every screen and Bit, a friendly robot helper who talks. Find duplicates and see CSV, Excel and Zoho CRM exports. Lead capture app, card scanner, mini CRM." />') }
    // v0.14 first draft: .replace('<title>Business Card Scanner (BCS)</title>', '<title>BCS preview v0.14</title>\n  <meta name="description" content="A clickable preview of Business Card Scanner (BCS), a mobile app that captures sales leads from business cards, QR codes, notes and voice notes. A home dashboard, swipeable lead cards, a big scan button, a guided demo tour, a help guide, three themes (Neon Grid, Dark and Light), an animated opening screen, reports with charts, backup and restore, install guidance and Bit, a friendly robot helper who talks. Find duplicates and see CSV, Excel and Zoho CRM exports. Lead capture app, card scanner, mini CRM." />') }
    // v0.14: plain description and author meta (no assistant-specific tags)
    // v0.14: .replace('<title>Business Card Scanner (BCS)</title>', '<title>BCS preview v0.14</title>\n  <meta name="description" content="A clickable preview of Business Card Scanner (BCS), a mobile app that captures sales leads from business cards, QR codes, notes and voice notes. A home dashboard, swipeable lead cards, a big scan button, a guided demo tour, a help guide, three themes (Neon Grid, Dark and Light), an animated opening screen, reports with charts, backup and restore, install guidance and Bit, a friendly robot helper who talks. Find duplicates and see CSV, Excel and Zoho CRM exports. Lead capture app, card scanner, mini CRM. By Praveen Sharma." />') }
    .replace('<title>Business Card Scanner (BCS)</title>', '<title>BCS preview v0.15</title>\n  <meta name="description" content="A clickable preview of Business Card Scanner (BCS), a mobile app that captures sales leads from business cards, QR codes, notes and voice notes. A home dashboard, swipeable lead cards, a big scan button, a guided demo tour, a help guide, three themes (Light, Dark and Neon Grid), an animated opening screen, reports with charts, backup and restore, install guidance and Bit, a friendly robot helper who talks and can be dragged anywhere. Tap sound and vibration. Find duplicates and see CSV, Excel and Zoho CRM exports. Lead capture app, card scanner, mini CRM. By Praveen Sharma." />') }
};

/**
 * v0.9 fix: the preview never runs the card reader or the AI and voice workers, so they are left out of its
 * single-file build (they would add about 200 MB). The normal build is not touched.
 */
const demoLeaveOutHeavy = {
  name: 'bcs-demo-leave-out-heavy',
  enforce: 'pre' as const,
  resolveId(id: string) {
    if (id === '@paddleocr/paddleocr-js') return fileURLToPath(new URL('./src/demo/heavy-stub.ts', import.meta.url));
    return null;
  },
  transform(code: string, id: string) {
    if (!/src[\\/]services[\\/](localAi|speech)\.ts$/.test(id)) return null;
    return code.replace(/new Worker\(new URL\('\.\.\/workers\/[a-z]+\.worker\.ts', import\.meta\.url\), \{ type: 'module' \}\)/g,
      "(() => { throw new Error('Not available in the preview'); })()");
  }
};

/**
 * v0.9 fix: the page host refuses a page holding the U+FFFD character, which some libraries use as text.
 * Inside the inlined scripts it is written as the escape \uFFFD instead, which means the same thing.
 */
/** v0.19: puts the app version (APP_VERSION in src/version.ts) on the opening screen in index.html */
const splashVersion = {
  name: 'bcs-splash-version',
  transformIndexHtml(html: string) {
    const v = /^export const APP_VERSION = '([^']+)'/m.exec(readFileSync(join(fileURLToPath(new URL('.', import.meta.url)), 'src', 'version.ts'), 'utf8'))?.[1] ?? '';
    return html.replace(/%BCS_VERSION%/g, v);
  }
};

/** v0.35: version.json next to the app, so an old saved copy can see that a newer version is live */
const versionFile = {
  name: 'bcs-version-file',
  apply: 'build' as const,
  generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => void }) {
    if (DEMO_BUILD) return;
    const v = /^export const APP_VERSION = '([^']+)'/m.exec(readFileSync(join(fileURLToPath(new URL('.', import.meta.url)), 'src', 'version.ts'), 'utf8'))?.[1] ?? '';
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: v }) });
  }
};

/** v0.21: dev server only: the reading bench posts its read lines here; saved to bench/results (kept out of git) */
const benchSave = {
  name: 'bcs-bench-save',
  apply: 'serve' as const,
  configureServer(server: { middlewares: { use: (path: string, fn: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void) => void } }) {
    server.middlewares.use('/__bench/save', (req, res) => {
      if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const dir = join(fileURLToPath(new URL('.', import.meta.url)), 'bench', 'results');
        mkdirSync(dir, { recursive: true });
        // v0.21: writeFileSync(join(dir, 'lines.json'), body);
        writeFileSync(join(dir, (req.url ?? '').includes('f=photo') ? 'photo.json' : 'lines.json'), body); // v0.24
        res.end('saved');
      });
    });
  }
};

const demoEscapeFffd = {
  name: 'bcs-demo-escape-fffd',
  closeBundle() {
    const f = join(OUT_DIR, 'index.html');
    try { writeFileSync(f, readFileSync(f, 'utf8').replace(/\uFFFD/g, '\\uFFFD')); } catch { /* no page built */ }
  }
};

// v0.14 phone testing: `npm run phone` / `phone:preview` set BCS_HTTPS=1 and serve over HTTPS on the Wi-Fi
// address with the certificate from scripts/lan-cert.mjs (camera, mic and offline need HTTPS on a phone)
const PHONE_HTTPS = process.env.BCS_HTTPS === '1'
  ? { key: readFileSync(join(fileURLToPath(new URL('.', import.meta.url)), '.cert', 'server.key')), cert: readFileSync(join(fileURLToPath(new URL('.', import.meta.url)), '.cert', 'server.crt')) }
  : undefined;

export default defineConfig({
  base: './',
  // v0.17: dev server only: pre-bundling the card reader breaks its worker ("OCR worker failed"), so it is left as is;
  // its plain CommonJS helpers are still pre-bundled. Does not change `npm run build`.
  optimizeDeps: {
    exclude: ['@paddleocr/paddleocr-js'],
    include: ['@paddleocr/paddleocr-js > clipper-lib', '@paddleocr/paddleocr-js > js-yaml', '@paddleocr/paddleocr-js > @techstark/opencv-js']
  },
  // v0.14: HTTPS for phone testing only; plain `npm run dev` is unchanged
  ...(PHONE_HTTPS ? { server: { https: PHONE_HTTPS, host: true }, preview: { https: PHONE_HTTPS, host: true } } : {}),
  // v0.9: preview build settings
  ...(DEMO_BUILD ? {
    publicDir: false,
    resolve: { alias: { 'virtual:pwa-register': fileURLToPath(new URL('./src/demo/pwa-stub.ts', import.meta.url)) } }
  } : {}),
  plugins: [
    react(),
    splashVersion, // v0.19
    versionFile, // v0.35
    benchSave, // v0.21
    dropUnusedOrtWasm,
    // v0.9: ...(DEMO_BUILD ? [demoEntry] : []),
    // v0.9 fix: the preview is built as one HTML file, so it never has to load a second file
    ...(DEMO_BUILD ? [demoLeaveOutHeavy, demoEntry, viteSingleFile(), demoEscapeFffd] : []),
    // v0.8: VitePWA({ ... }) was always on; v0.9 leaves it out of the preview build
    !DEMO_BUILD && VitePWA({
      registerType: 'autoUpdate',
      // v0.6: includeAssets: ['icon.svg'],
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'],
      manifest: {
        // v0.5: name: 'Offline Lead Capture',
        name: 'Business Card Scanner (BCS)',
        // v0.5: short_name: 'Leads',
        short_name: 'BCS',
        // v0.5: description: 'Capture business cards, notes and voice leads fully offline.',
        description: 'Business Card Scanner (BCS): scan cards, QR codes, notes and voice leads, fully offline.',
        // v0.9: theme_color: '#111827', background_color: '#f7f8fa',
        theme_color: '#05080a',
        background_color: '#05080a',
        display: 'standalone',
        start_url: '.',
        // v0.14: one app identity; links to BCS open the installed app (Android Chrome), reusing an open window
        id: './',
        scope: './',
        display_override: ['standalone', 'minimal-ui'],
        launch_handler: { client_mode: ['navigate-existing', 'auto'] },
        handle_links: 'preferred',
        orientation: 'portrait',
        categories: ['business', 'productivity'],
        shortcuts: [
          { name: 'Scan a card', short_name: 'Scan', url: './#/camera/single', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Reports', short_name: 'Reports', url: './#/reports', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Back up', short_name: 'Backup', url: './#/backup', icons: [{ src: 'icon-192.png', sizes: '192x192' }] }
        ],
        // v0.6: icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
        // v0.7: PNG icons as well, because Android needs them to offer "Install app"
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        // v0.2: globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm}'],
        // v0.2: large on-device AI files are not precached; they are cached on first use (Settings > AI models)
        // (dist-*.js is the lazily loaded OCR library chunk, ort.bundle*.js / *.wasm its ONNX Runtime)
        // v0.2: globIgnores: ['**/worker-entry-*.js', '**/dist-*.js', '**/ort.bundle*.js', '**/*.wasm', 'ort/**', 'models/**'],
        // v0.3: the small QR/barcode reader wasm (~1 MB) is precached so scanning codes works offline from the first visit
        // v0.3: globIgnores: ['**/worker-entry-*.js', '**/dist-*.js', '**/ort.bundle*.js', '**/ort-wasm*.wasm', 'ort/**', 'models/**'],
        globIgnores: ['**/worker-entry-*.js', '**/dist-*.js', '**/ort.bundle*.js', '**/ort-wasm*.wasm', 'ort/**', 'ort-tf/**', 'models/**'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        // v0.14: opens the right screen when a notification is tapped
        importScripts: ['sw-notify.js'],
        runtimeCaching: [
          // same cache name as src/services/models.ts, so files downloaded there are served offline here
          // v0.3: { urlPattern: ({ url }: { url: URL }) => /\/(ort|models)\//.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'lead-app-models-v1' } },
          { urlPattern: ({ url }: { url: URL }) => /\/(ort|ort-tf|models)\//.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'lead-app-models-v1' } },
          { urlPattern: ({ url }: { url: URL }) => /\/assets\/(worker-entry-.*|dist-.*|ort\.bundle.*)\.js$|\/assets\/.*\.wasm$/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'lead-app-ocr-runtime-v1' } }
        ]
      }
    })
  ],
  // v0.8: build: { chunkSizeWarningLimit: 1200 },
  build: { chunkSizeWarningLimit: 1200, outDir: OUT_DIR },
  test: { environment: 'node' }
} as any);
