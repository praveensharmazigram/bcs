# Business Card Scanner (BCS) — v0.14

**Author:** Praveen Sharma · © 2026 Praveen Sharma. All rights reserved. See `COPYRIGHT`.

<!-- v0.10 title: # Business Card Scanner (BCS) — v0.10 -->

<!-- v0.9 title: # Business Card Scanner (BCS) — v0.9 -->

<!-- v0.8 title: # Business Card Scanner (BCS) — v0.8 -->

<!-- v0.1 title: # Offline Lead Capture (web app v0.1) -->

Mobile-first, installable web app (PWA) that captures leads fully offline: business card photos, voice notes, notes and manual entry, with duplicate blocking/merging and CSV / Excel / ZIP export.
Later phases add on-device card reading, QR/barcode, voice transcription, AI summaries and offline team sync. See `docs/offline-lead-app-build-spec-v0.8.md` (spec for developers) and `docs/offline-lead-app-guide-v0.8.html` (guide).

## What's new in v0.15
- Light is the default theme, and every screen (the camera too) keeps the theme you pick.
- Cards can be anywhere in the camera picture and at any angle; the box is only a guide. Sideways and upside-down cards are turned upright, and the photo is cut down to the card.
- Bit starts at the top and can be dragged anywhere on the screen; the spot is remembered.
- One font-size scale across the app, tidier section headings, and plain fonts for times in Light and Dark.
- Removing a dropdown value or a custom field now reaches linked phones (`src/sync/lists.ts`).
- Soft tap sound (on by default in Neon Grid) and short vibration (on by default), switchable in Settings › Look.
- Phone testing over USB (`npm run phone:usb`); see `TESTING.md`. Project notes in `CLAUDE.md` and `CODEMAP.md`.

## What's new in v0.14
- Animated opening screen (tap the card), online/offline indicator in the top bar.
- Install: one-tap install with progress toasts on Android and desktop Chrome/Edge; step-by-step Share > Add to Home Screen guide on iPhone; links open the installed app where the browser supports it.
- Data safety: asks the browser to keep data, backup reminders, one-tap backup (optional password) to a folder, Share or Downloads, restore, and a "what survives what" table.
- Learns on the phone: your corrections, frequent companies, titles, events and note phrases are suggested back (nothing leaves the phone).
- Notifications for backups due, scans finished, teammate changes and follow-ups due today.
- Reports: period, event and teammate filters, KPIs, charts with a table view, CSV/Excel export.
- Authorship and copyright rule: see section 25 of the build spec.

## Run locally
```bash
npm install
npm run dev        # open the printed URL; on a phone use the same Wi-Fi + your PC's IP
npm test           # unit tests (normalization, IDs, duplicates, export)
npm run build      # production build in dist/
npm run preview    # serve the build (service worker active)
```

## Test on your phone (same Wi-Fi)
Phones allow the camera, microphone and offline mode only over HTTPS, so these commands serve the app over HTTPS with a local test certificate.
```bash
npm run phone           # live-reloading dev app: https://<PC-IP>:5173
npm run phone:preview   # built app with offline mode: https://<PC-IP>:4173
```
1. The terminal prints two links with QR codes. Phone and PC must be on the same Wi-Fi.
2. First time on each phone, open `http://<PC-IP>:5180` and install the test certificate:
   - **Android:** Settings › Security › Encryption & credentials › Install a certificate › CA certificate › `bcs-local-ca.crt`.
   - **iPhone:** open the link in Safari › Allow › Settings › Profile Downloaded › Install, then Settings › General › About › Certificate Trust Settings › turn on "BCS Local Test CA".
3. Open the app link. If Windows Firewall asks, allow Node.js on private networks.
4. Offline check: with `phone:preview`, Add to Home Screen, turn on airplane mode, open the app again.

The certificates live in `.cert/`; keep that folder private and never share it. Remove the test certificate from the phone when you stop testing.

## Test on an Android phone with a USB cable
Use this when the PC's firewall blocks Wi-Fi testing. No certificate is needed.
```bash
npm run phone:usb           # live-reloading dev app
npm run phone:usb:preview   # built app with offline mode
```
1. First time only: download `platform-tools-latest-windows.zip` from Google (the command prints the link) to Downloads; the command unpacks it into `tools/`.
2. On the phone, once: Settings › About phone › tap "Build number" 7 times, then Developer options › turn on "USB debugging".
3. Plug in the phone, tap "Allow" on the USB debugging message, then open `http://localhost:5173` (or `:4173` for the preview) in Chrome on the phone.

## Easiest phone test: put it online by drag and drop
Works on iPhone and Android, on any network, with no admin rights, cables or certificates.
```bash
npm run web
```
It builds the app, opens the `dist` folder and the Netlify Drop page. Drag `dist` onto the page, open the `https://….netlify.app` link on the phone, then install it (Android Chrome › Install app; iPhone Safari › Share › Add to Home Screen). Anyone with the link can open it.

## Put it on a website
1. `npm run build`, then upload the `dist/` folder to any static web host with HTTPS.
2. Open the site on the phone once while online, then "Add to Home screen". After that it works with no internet.

`base: './'` in `vite.config.ts` keeps paths relative, so it works under any sub-folder and inside Capacitor (APK phase).

## What works in v0.1 (build phase 1)
- Lead form with formatting: phones (international format, mobile/work detection, default country from Settings), emails (fixes "(at)" and ",com"), websites, names (Dr/Mr to prefix).
- Lead IDs `PREFIX-YYMMDD-DEVICE-SEQ`, unique per phone; card images renamed `{leadId}_{company}_{name}_C{n}{side}.jpg` and kept in sync when the name or company changes.
- Card photo (front, or front + back), voice note recording, notes; add more later on any lead.
- Duplicate engine: exact (email/phone) blocked, strong (similar name + same company/website) warned, merge with history log.
- Missing-field panel with suggestions (company from email domain, website, current event, country).
- Custom fields (text, number, date, dropdown, multi-select, checkbox, phone, email, URL), required fields, editable dropdown values.
- Export CSV (Excel-safe UTF-8), formatted Excel (Leads, Notes, Duplicates, Fields sheets), ZIP with renamed card images and README; column picker and order; share sheet on mobile.
- Offline after first load (service worker), data in IndexedDB with persistent storage request.

## What works in v0.2 (build phase 2: card reading)
- Camera with a card guide and auto-capture (takes the photo when the card is steady and sharp), torch, gallery import.
- Modes: Single (keep shooting), Front + back (one lead), Batch (up to 6 cards in one photo, cut out automatically).
- Cards are read on the device by PaddleOCR (PP-OCRv5 mobile) in a background worker, then parsed into name, title, company, emails, phones (with labels), website, LinkedIn and address.
- Scans wait under Review; open one to check the filled fields and save. Other text from the card can be added to the note with a tap.
- Same-card warning when a photo matches a card already saved.
- One-time model download (about 45 MB) in Settings > AI models; afterwards it works offline.
- Optional: `npm run fetch-models` saves the model files into public/models so your own site serves them.

## What works in v0.3 (build phase 3: QR codes and barcodes)
- Camera mode "QR / barcode": reads QR, EAN/UPC, Code 128/39, Data Matrix, PDF417 and more, live, offline (built-in browser reader where available, otherwise ZXing WebAssembly bundled with the app).
- Contact codes (vCard, MECARD, BIZCARD, mailto, tel, LinkedIn links) become a lead draft in Review; other codes (product barcodes, links, text, Wi-Fi name) are kept as a note. Wi-Fi passwords are never copied.
- When a business card photo has a QR code on it, its exact details are used first and the card reading fills the rest.
- Lead > QR tab: a contact QR code (vCard) and a Code 128 barcode of the lead ID, with Download and Share.
- More > QR & barcode maker: make a QR code or barcode from any text.

## What works in v0.4 (build phase 4: voice transcription)
- Voice notes are turned into text on the device by Whisper (multilingual: English, Hindi and mixed speech). Choose the language in Settings, or "Any language, written in English".
- One-time model download in Settings > AI models: tiny (about 45 MB, Lite), base (about 80 MB, Standard) or small (about 250 MB, Max).
- With Auto-transcribe on, new voice notes are transcribed in the background; otherwise tap Transcribe on the lead's Voice tab. Transcripts can be edited.
- Each transcript is also saved as a note, so it appears in Excel, CSV and ZIP exports.

## What works in v0.5 (build phase 5: AI assist)
- Notes and voice transcripts are read for lead details (contact data, quality, opportunity type, source, status, follow-up date, custom fields through their detection keywords). Sure matches fill empty fields; the rest are suggestions on the lead. Each value shows where it came from.
- Lead summaries: on-device Qwen2.5 0.5B when downloaded (about 480 MB), otherwise the key sentences.
- Smart scan for handwriting and hard cards: Florence-2 (about 270 MB), used when the card reader is unsure, always, or never.

## What works in v0.6 (build phase 6: offline team work)
- More > Team and backup: pair phones on the same Wi-Fi or hotspot with QR codes (WebRTC, no internet, no server). The host relays to all guests.
- Field-level merging: different fields edited on two phones are both kept; the same field keeps the later edit.
- Presence banner: who else is viewing or editing a lead.
- Sync file ZIP: share or keep as backup; importing merges.

## What works in v0.7 (build phase 7: polish)
- Zoho CRM Leads CSV export preset.
- Faster duplicate scan, stale-save protection, merge propagation, batch-scan cleanup, PNG app icons, smaller build.

## What works in v0.8 (build phase 8: Android)
- Capacitor Android project in `android/` (app id `app.bcs.scanner`).
- `npm run apk:sync`, `npm run apk:open`, `npm run apk:debug`.

## Look (v0.10)
- A terminal-style theme in dark (neon green and cyan on near-black) and light (deep green on pale mint, black keys with green type), with glass panels and a faint grid. Settings > Look: follow the phone, dark or light. Kept on the phone (localStorage).
- Bit, the buddy bot (an original SVG robot): greets you on Home, reports scans on the camera and in Review, points out missing details on a lead, and gives a tip when tapped. × hides it on one screen; Settings > Look hides it everywhere.
- Styles live in src/ui/theme.css on top of src/ui/styles.css; no features or layouts changed.

## Structure (v0.11)
- **Tab bar:** Home, Leads, a big centre Scan button, Cards and Menu. On a wide screen it becomes a side rail.
- **Scan sheet:** every way to capture: card photo, front and back, batch, QR or barcode, gallery, voice note, type it in, plus the Review count.
- **Home:** stat tiles (added today, top-quality leads, waiting in Review, duplicates), a needs-info bar, a thought for today, quick actions and recent activity.
- **Leads:** search, filter chips, swipe left to call, email or add a note, hold to select and export. Long lists are drawn 60 at a time.
- **Lead page:** a header card with quick actions and who added or updated it, then tabs for Info, Notes, Voice, Cards, QR and History. Edits open in bottom sheets.
- **Menu:** Profile, Scans to review, Duplicates, Team, Export, QR maker, Card gallery, Settings, Help guide and Guided demo.
- **Bit:** a floating helper with a small chat (tips, quotes, help). He speaks with the phone's own offline voice; mute him from his panel or Settings.
- **Help and demo:** a searchable help guide, and an 11-step guided tour. In the installed app the demo runs on a separate sample database (`bcs-demo`); Exit demo deletes it and returns to your own data untouched.
- **Profile:** name, email, phone, role and team. The name is stamped on every lead, note, voice note and card (Created By and Updated By in exports). Only the name is shared with linked phones.
- **Themes (v0.12):** Light and Dark (clean, `plain.css`) and Neon Grid (the hacker look, `theme.css`). Phone setting follows the phone between Light and Dark. `src/ui/look.ts` holds the `THEMES` list; a new theme is one entry there plus one CSS variables block keyed by `data-bcs-theme`.
- **Theme switch (v0.13):** a button in the top bar of every screen (`ThemePicker.tsx`) opens a picker with previews; also in the Menu, Settings and Bit. The app opens in Neon Grid until a theme is picked.
- **After each scan (v0.13):** `FollowUpSheet.tsx` asks for quality, type, a note and a voice note. `services/followUp.ts` saves each answer to the scan's draft at once (also to cards cut from a batch photo); a recording is saved every second. Skipped items become `followSkip` reminders on the lead.
- **Teamwork:** pair with any one teammate and you reach the whole team. Phones pass messages on, then open direct links to each other by themselves (the invitation codes travel through the mesh), so when one phone leaves the rest stay linked. A 5-second heartbeat closes quiet links.
- **Bluetooth plan for the APK:** a Capacitor plugin wrapping Google Nearby Connections (Bluetooth plus Wi-Fi Direct, no router needed) will carry the same sync messages, so the engine does not change. Until then, pairing needs one shared Wi-Fi or a phone hotspot.

## Preview build (v0.9)
- `npm run build:demo` makes `dist-demo/`: the same app with sample data (9 leads, cards, notes, voice notes, custom fields, a duplicate pair, scans waiting in Review), nothing required, and no service worker.
- Camera, microphone and model downloads are stood in for: "Shoot a sample card" and "Add a sample voice note" buttons; the card reader returns the sample card's text, and everything after it (parsing, duplicates, saving, summaries, exports) is the real code. Exported files are shown inside the page. Data lives in memory and resets on reload.
- The normal `npm run build` is unchanged; every preview branch is behind `DEMO` (src/demo/flag.ts) and is removed from it.

## Tests
`npm test` runs 53 tests. Not yet checked on a real phone: camera, model downloads, voice, pairing over a hotspot, APK install.

## Known limits
- Removing a custom field or a dropdown value on one phone does not remove it on linked phones.
- Bluetooth discovery is not added; phones pair with QR codes.

## Code rule for later changes
When replacing or removing code, keep the old lines as commented-out code, and never remove the owner's comments.
