# Business Card Scanner (BCS) — Build Spec v0.8

<!-- v0.4 title: # Offline Lead Capture App — Build Spec v0.1 -->

<!-- v0.13: Audience: any developer building the app. Owner: Praveen. -->
Audience: the developer building the app. Owner, author and copyright holder: Praveen Sharma.
Phase 1 = installable offline web app (PWA) on any static HTTPS host. Phase 2 = Android APK via Capacitor.

---

## 1. Goals and hard rules

1. **Fully offline after first load.** App shell, models and data live on the device. No call to any server during normal use.
2. **Capture fast:** business card (single, double-sided, many cards in one photo), handwritten contact note, QR/barcode, manual entry, voice note.
3. **Auto-fill a lead form** from scans and notes; ask the user only for what is missing, with suggestions.
4. **Never lose or silently duplicate a lead:** detect, block, merge or link duplicates and keep a log.
5. **Add more later:** extra notes, voice notes, card images and custom fields can be added to any lead at any time.
6. **Export:** CSV, formatted Excel (.xlsx), and a ZIP of renamed card images plus the lead sheet.
7. **Work together offline:** several phones on the same Wi-Fi/hotspot edit the same leads without conflicts or lag.
8. **No hard-coded org values.** Company name, default country, lead-ID prefix, picklist values, team members: all from Settings.
9. **Code rules for later changes:** when replacing code, keep old lines as commented-out code; never remove Praveen's comments.

### Honest limits (keep in the UI's help text)
- Cloud vision services cannot run offline and cannot be embedded. On-device models are used instead.
- Printed cards: high accuracy. Clear handwriting: fair. Messy handwriting: low; user confirms fields.
- Big models need a one-time download (see §4) and a phone with WebGPU for good speed. Low-end phones fall back to lighter models.
- A pure web app cannot discover nearby phones by itself; pairing is by QR code. Bluetooth/Nearby comes with the APK.

---

## 2. Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Build | Vite + React + TypeScript | Simple static-host deploy; Capacitor-ready |
| PWA / offline | `vite-plugin-pwa` (Workbox) | Precache app shell; runtime cache for model files |
| Local DB | IndexedDB via **Dexie** | Leads, cards, notes, audio, logs |
| Large files | IndexedDB blobs; models in Cache Storage / OPFS | Ask `navigator.storage.persist()` on first run |
| Shared state (collab) | **Yjs** CRDT + `y-indexeddb` | Conflict-free merges |
| Collab transport | WebRTC data channel, signalled by QR codes (no server) | Fallback: sync file via share/QR |
| Printed text OCR | **PaddleOCR PP-OCRv5 mobile** via `@paddleocr/paddleocr-js` (ONNX Runtime Web, worker mode) | Self-host model tars under `/models/` |
| Card finding / crop | OpenCV.js (contours + perspective warp), or PP-OCR det boxes clustering | Handles many cards in one photo |
| "Smart scan" (handwriting, messy cards, layout understanding) | Vision-language model via **Transformers.js** on WebGPU, optional download: GLM-OCR (q4f16, ~635 MB) or Florence-2 base (~250 MB) / SmolVLM-256M (~250 MB) | User chooses in Settings → AI Models |
| Fallback OCR | Tesseract.js | Only when ONNX fails |
| Field parsing | Rule engine (regex + dictionaries) + `libphonenumber-js` | Always on, instant |
| Voice to text | Whisper base (multilingual, quantized ~60–80 MB) via Transformers.js; Whisper tiny for low-end; Moonshine for English-only fast mode | Hinglish/Hindi needs Whisper |
| Summary + field detection from notes | Small LLM via **WebLLM** (Qwen 0.5–1.5B or Gemma 1B class, q4, ~400 MB–1 GB) | Optional; rule-based fallback |
| QR/barcode scan | Native `BarcodeDetector` when present, else `zxing-wasm` | QR, EAN, UPC, Code128, Code39, DataMatrix, PDF417 |
| QR/barcode generate | `qrcode` (QR), `bwip-js` (all 1D/2D barcodes) | vCard QR for a lead |
| Excel | **ExcelJS** | Styling, frozen header, column widths, data validation |
| ZIP | JSZip | Card images + sheet |
| Fuzzy match | Jaro-Winkler (own util) + dHash image hash | Duplicate engine |
| APK (phase 2) | Capacitor + plugins (Camera, Filesystem, Share, BLE/Nearby, local HTTP server) | Same codebase |

All library and model files must be bundled or self-hosted inside the app (no CDN at runtime).

---

## 3. Architecture

```
UI (React screens)
  │
  ├── stores (Zustand) ── repo layer (Dexie + Yjs doc)
  │                         ├── leadsRepo / cardsRepo / notesRepo / audioRepo
  │                         └── syncService (Yjs ↔ peers)
  │
  ├── pipelines (run in Web Workers, never block UI)
  │     ├── scanPipeline: image → detect cards → crop/deskew → OCR → parse → candidate fields
  │     ├── smartScanPipeline: image → VLM prompt → JSON fields
  │     ├── voicePipeline: audio → Whisper → transcript → (LLM) summary + fields
  │     ├── codePipeline: image/camera → QR/barcode decode → vCard/MECARD/URL/text parse
  │     └── dupPipeline: candidate lead → duplicate matches
  │
  ├── services: normalize, leadId, fileNaming, export (csv/xlsx/zip), modelManager
  └── service worker (offline shell + model cache)
```

Background work: a job queue in IndexedDB (`jobs` table). Capture screens enqueue jobs and return at once; a worker pool processes them (scan, transcribe, summarize). Job states: `queued → running → done | failed | needs_review`. Survives app restarts.

---

## 4. Model manager

- Settings → AI Models lists each model: purpose, size, status (not downloaded / downloading x% / ready), device support (WebGPU yes/no).
- Download only over the network the user chooses; resume on failure; store in Cache Storage keyed by model id + version.
- Profiles:
  - **Lite** (≈ 120 MB): PP-OCRv5 mobile + Whisper tiny + rules only.
  - **Standard** (≈ 400–500 MB): Lite + Whisper base + small LLM (0.5B).
  - **Max** (≈ 1–1.5 GB): Standard + VLM smart scan + 1–1.5B LLM.
- Detect capability at startup: `navigator.gpu`, device memory, storage quota. Suggest a profile.
- Every AI feature has a non-AI fallback so the app always works.

---

## 5. Data model (Dexie tables; mirrored in Yjs maps for shared workspaces)

All records: `id` (uuid v7), `createdAt`, `updatedAt`, `createdBy` (deviceId/userName), `updatedBy`, `deleted` (soft delete), `rev`.

### Lead
| Field | Type | Notes |
|---|---|---|
| leadId | string | Human ID, see §6 |
| firstName, lastName, fullName | string | |
| title, department | string | |
| company | string | |
| emails | `{value, type, primary}`[] | normalized lowercase |
| phones | `{e164, display, type: mobile/work/fax/other, primary}`[] | |
| websites | string[] | normalized |
| address | `{line1, line2, city, state, postalCode, country}` | |
| social | `{linkedin, x, other}` | |
| leadQuality | picklist | default values: Hot, Warm, Cold (editable) |
| opportunityType | picklist | default values editable in Settings |
| status | picklist | New, Contacted, Qualified, Lost… (editable) |
| source | picklist | Event/booth/referral… (editable) |
| eventName | string | current event set in Settings, auto-applied |
| tags | string[] | |
| customFields | `{[fieldKey]: value}` | see Custom field defs |
| summary | string | auto or manual |
| fieldSources | `{[field]: {from: 'ocr'/'vlm'/'qr'/'voice'/'note'/'manual', confidence}}` | shows badges in UI |
| missingFields | string[] | computed |
| duplicateOf | leadId? | when linked |
| cardIds, noteIds, voiceNoteIds | string[] | |

### Card (image)
`id, leadId, cardCode (§6), side (front/back/other), seq, originalBlobRef, croppedBlobRef, thumbnail, ocrText, ocrBoxes, scanEngine, dHash, width, height`

### Note
`id, leadId, text, kind (typed/handwritten-scan/voice-transcript), autoSummary`

### VoiceNote
`id, leadId, audioBlobRef, durationSec, transcript, transcriptLang, summary, status`

### CustomFieldDef
`key, label, type (text/number/date/picklist/multiselect/checkbox/phone/email/url), options[], required, showInList, exportOrder, autoDetectHints[] (keywords for parser)`

### Picklist
`key, values[{value, color, order}]` (leadQuality, opportunityType, status, source…)

### DuplicateLog
`id, leadIdA, leadIdB, matchType, score, action (blocked/merged/linked/kept-both), by, at`

### Settings
`orgName, leadIdPrefix, defaultCountry (ISO from locale on first run), deviceName, userName, currentEvent, autoSummary (on/off), autoTranscribe, modelProfile, exportColumns[], fileNamePattern, duplicateMode (block/warn/auto-merge)`

### Job
`id, type, payloadRef, status, progress, error, createdAt`

---

## 6. IDs and file naming (unique + linked)

**Device code:** 4-char base32 generated once per install (`deviceCode`), editable.

**Lead ID:** `{PREFIX}-{YYMMDD}-{DEVICE}-{SEQ}` e.g. `LD-261217-K7QX-0042`
- PREFIX from Settings (default `LD`).
- SEQ = per-device daily counter, 4 digits. Device code makes it unique across phones even when offline.

**Card code:** `{LeadID}-C{n}{side}` e.g. `LD-261217-K7QX-0042-C1F` (F/B/O).

**Card file name (export and storage):**
`{LeadID}_{Company}_{FullName}_C{n}{side}.jpg` → `LD-261217-K7QX-0042_Acme-Corp_Ravi-Kumar_C1F.jpg`
- Slugify: ASCII-fold, spaces → `-`, strip `\/:*?"<>|`, max 40 chars per part, empty part → `NA`.
- Pattern editable in Settings with tokens `{leadId} {company} {name} {n} {side} {date} {event}`.
- Same pattern for voice files: `{LeadID}_V{n}.webm`.

The export sheet has columns `Card Files` (`;`-separated names) so every image links to its row.

---

## 7. Normalization rules

| Field | Rule |
|---|---|
| Phone | `libphonenumber-js`; default region = Settings.defaultCountry; store E.164; display in international format; classify mobile/fixed; keep extension; reject < 7 digits |
| Email | trim, lowercase, fix OCR slips (`(at)`→`@`, `,com`→`.com`, spaces), validate; split multiple |
| Website | lowercase host, add `https://` if missing, drop trailing `/`, strip `www.` only for matching key, keep for display |
| Name | Title Case unless all-caps acronym; split first/last; move honorifics (Mr, Dr…) to prefix |
| Company | trim, collapse spaces, keep legal suffix (Pvt Ltd, LLC…) |
| Domain hint | if company empty, suggest from email/website domain (skip public mail domains list) |
| Address | detect postal code + city from dictionaries per country; never guess silently |

OCR error fixes for phone/email: `O→0`, `l/I→1` in digit runs; `rn→m` in domains only when result validates.

---

## 8. Capture flows

### 8.1 Card scan (single, double-sided, multi-card)
1. Camera screen with auto-capture when a card rectangle is stable; buttons: Single, Front+Back, Batch (many cards), Gallery import.
2. Detect card quads (OpenCV contours, filter by aspect 1.4–2.0 and area). For each quad → perspective warp → enhance (contrast, deskew).
3. Batch mode: one photo with N cards → N candidate leads; user sees a grid to confirm.
4. OCR (PP-OCR) → text lines with boxes → **parser** assigns fields by pattern + position + font-size rank (largest line near top = name or company).
5. If confidence low, or handwriting detected (low OCR score / no printed layout), and VLM is downloaded → run smart scan with a JSON-only prompt; merge results by confidence.
6. Duplicate check (§10) → review sheet (§9) → save.

Capture never waits for OCR: images save immediately with status `processing`; list shows a spinner badge.

### 8.2 Handwritten lead / contact note
Same as card but parser expects free layout; VLM preferred; always goes to review.

### 8.3 QR / barcode
- Scan: vCard / MECARD / `BIZCARD` → full lead; URL → website (+ LinkedIn detection); email/tel → field; plain text → note.
- Generate: from a lead → vCard QR (share contact), Lead ID as Code128 barcode (badge/label), any text → QR/barcode of chosen type; save PNG / share.

### 8.4 Voice note
- Record (MediaRecorder, opus/webm); waveform; pause/resume; attach to lead or create new lead.
- If Auto-transcribe on → Whisper job → transcript; if Auto-summary on → LLM job → summary + extracted fields (quality, opportunity type, budget, follow-up date, custom fields by hints). Fallback summary: first 2 sentences + keyword hits.
- Extracted values never overwrite user-entered values; they appear as suggestions.

### 8.5 Manual entry and "add later"
Any lead detail screen has `+ Note`, `+ Voice`, `+ Card`, `+ Field`.

---

## 9. Missing-field prompts and suggestions

- After any capture, compute `missingFields` = required fields (Settings + custom defs) that are empty.
- Show a bottom sheet "3 details missing" with one row per field: input + up to 3 suggestion chips.
- Suggestion sources: other OCR lines not yet assigned, email domain → company/website, phone country → country, current event, last-used picklist value, values from voice/notes.
- Auto-detect from notes/voice with keyword hints: e.g. "hot", "urgent", "budget approved" → leadQuality Hot (suggestion, user confirms unless Settings says auto-apply).
- User can Skip; lead gets a "Needs info" badge and filter.

---

## 10. Duplicate engine

Keys computed on save: `emailKeys`, `phoneKeys (E.164)`, `domainKey`, `nameCompanyKey` (normalized), `card dHash`.

| Match | Rule | Default action |
|---|---|---|
| Exact | same email OR same E.164 phone | Block, offer Merge / Open existing |
| Strong | same name (JW ≥ 0.92) + same company or domain | Warn, offer Merge / Link / Keep both |
| Weak | same name only, or same company + similar title | Show "Possible duplicate" badge |
| Same card | dHash Hamming ≤ 6 | Block re-scan, offer "Add as extra image" |

- **Merge:** field-by-field picker (keep A / keep B / keep both for multi-value), union of cards, notes, voice; loser becomes tombstone `duplicateOf` → winner; logged.
- Mode in Settings: Block / Warn / Auto-merge exact.
- Duplicates screen lists all pairs from the log and live suspects.
- Across devices: the same engine runs after each sync merge; flags, never auto-deletes.

---

## 11. Collaboration offline

> v0.6 note: as built, Yjs was not used. Sync uses per-field clocks and field-level last-writer-wins; see section 22. The text below is the original plan.

**Model:** a *Workspace* = one Yjs document (leads, notes metadata, picklists, custom field defs). Blobs (images/audio) sync as content-addressed chunks on demand.

**Pairing (web app, no internet):**
1. Host taps "Start session" → creates WebRTC offer → shows as QR (compressed SDP).
2. Guest scans → shows answer QR → host scans. Data channel opens over the shared Wi-Fi/hotspot (host ICE candidates, no STUN).
3. Host can relay to more guests (star topology, host fans out Yjs updates). Up to ~6–8 phones recommended.

**Conflict handling:** Yjs merges text and maps per field; last writer wins per field with Lamport order; the lead shows "Edited by Ravi 2 min ago" chips. Presence: who is viewing which lead (awareness protocol) and a soft lock indicator while someone edits a field.

**Performance:** updates are small binary deltas; images sent only when opened or on "Sync media"; throttle UI re-render; worker handles encoding.

**Fallbacks:** (a) Sync file: export `.leadsync` (Yjs update + media) and share via any channel/USB; import merges. (b) Phase 2 APK: Bluetooth LE / Nearby Connections / local WebSocket server on host phone, auto-discovery.

---

## 12. Screens

1. **Home / Capture hub:** big buttons Scan Card, Batch, Voice, QR, Manual; current event chip; job queue badge.
2. **Camera:** live quad overlay, auto-capture, side toggle, flash.
3. **Batch review grid:** cropped cards with detected name/company; tick to keep.
4. **Lead review/edit:** fields with source badges (OCR/AI/QR/Voice/Manual) and confidence colour; missing sheet; duplicate banner.
5. **Leads list:** search, filters (quality, opportunity, status, event, needs info, duplicates, date), sort, card thumbnails, multi-select for export/delete/tag.
6. **Lead detail:** tabs Info / Cards / Notes / Voice / Activity (edit history, who changed what).
7. **Cards gallery:** all card images, open full screen, re-run scan, reassign to lead.
8. **Duplicates.**
9. **QR & Barcode:** Scan / Generate.
10. **Collaborate:** start/join session, peers, sync status.
11. **Export:** format (CSV / XLSX / ZIP), scope (all / filtered / selected), column picker and order, date range.
12. **Settings:** org, lead-ID prefix, default country, device name, picklists, custom fields, required fields, duplicate mode, AI models, file-name pattern, backup/restore.

UI: mobile-first, bottom nav (Capture, Leads, Cards, More), dark/light, large touch targets, works one-handed.

---

## 13. Export format

**CSV:** UTF-8 with BOM (Excel-friendly), comma, quoted, ISO dates, one row per lead; multi-values `;`-separated; phones in E.164 plus a display column.

**XLSX (ExcelJS):**
- Sheet `Leads`: bold header with fill, frozen top row, autofilter, column widths auto-fit (cap 50), phone columns as text, email/website as hyperlinks, picklist columns with data validation lists, quality colour fill.
- Sheet `Notes`: LeadID, type, text, created.
- Sheet `Duplicates`: from the log.
- Sheet `Fields`: dictionary of columns and custom fields.

**ZIP:** `Leads_{org}_{date}_v{appVersion}.zip`
```
leads.xlsx
leads.csv
cards/LD-..._Acme-Corp_Ravi-Kumar_C1F.jpg
voice/LD-..._V1.webm   (optional)
README.txt             (column meanings, naming pattern)
```

Default columns: Lead ID, Full Name, First, Last, Title, Company, Email 1, Email 2, Mobile, Work Phone, Website, LinkedIn, City, State, Country, Lead Quality, Opportunity Type, Status, Source, Event, Tags, Summary, Notes (latest), Custom fields…, Card Files, Created At, Created By, Updated At, Duplicate Of.

---

## 14. Folder structure

```
offline-lead-app/
  app/
    index.html
    vite.config.ts
    package.json
    public/
      icons/  manifest assets
      models/ (self-hosted model files, download script)
    src/
      main.tsx  App.tsx  routes.tsx
      db/        schema.ts  repos/*.ts
      sync/      ydoc.ts  webrtcQrSignal.ts  syncFile.ts
      pipelines/ scan.worker.ts  smartScan.worker.ts  voice.worker.ts  llm.worker.ts  code.ts  dup.ts
      parse/     cardParser.ts  noteParser.ts  dictionaries/*.json
      services/  normalize.ts  leadId.ts  fileNaming.ts  export/*.ts  modelManager.ts  jobs.ts
      ui/        screens/*  components/*  styles.css
      utils/     jaroWinkler.ts  dhash.ts  slug.ts
    tests/       unit tests (vitest) for parse/normalize/dup/leadId/export
  docs/          build spec + HTML guide
  scripts/       fetch-models.mjs
```

---

## 15. Phased build order

| Phase | Scope | Done when |
|---|---|---|
| **P1 Core** | Vite+React+PWA shell, Dexie schema, Settings, lead ID, normalization, manual lead form, list + detail, notes, duplicate engine (exact + fuzzy), CSV/XLSX/ZIP export, unit tests | Works offline on phone, export opens cleanly in Excel |
| **P2 Camera + OCR** | Camera, card detection/crop, PP-OCR worker, card parser, batch, front/back, card naming, dHash dup | Printed card → filled lead in < 5 s on mid phone |
| **P3 QR/Barcode** | Scan (BarcodeDetector/zxing), vCard parse, generate QR/barcodes, share | Scan a vCard QR → lead |
| **P4 Voice** | Recorder, Whisper worker, transcript, rule summary | Voice note transcribed offline |
| **P5 AI assist** | Model manager, WebLLM summary + field extraction, VLM smart scan, missing-field suggestions | Handwritten note → suggested fields |
| **P6 Collaboration** | Yjs workspace, QR-signalled WebRTC, presence, sync file | 3 phones edit same lead, no conflict |
| **P7 Polish** | Custom fields UI, required fields, filters, backup/restore, accessibility, performance | |
| **P8 APK** | Capacitor, native camera/files/share, BLE/Nearby discovery | Installable APK |

---

## 16. Testing
- Unit: parser on a fixture set of card texts (multiple countries/formats), normalization, lead ID uniqueness, duplicate scoring, export column order.
- Device: Android Chrome mid-range (no WebGPU fallback), iPhone Safari (storage limits), airplane mode run.
- Collaboration: 3 devices on hotspot, concurrent edits on same field, one device offline then rejoins.

## 17. Decisions (defaults chosen in v0.2; Praveen can override)
1. Required fields: fullName, company, contact (email or phone). Settings > Required fields.
2. Opportunity Type picklist: New Business, Partnership, Upsell, Renewal, Vendor, Other (editable).
3. Languages: cards = PP-OCRv5 mobile (Latin/English; a Devanagari rec model can be added as a second pack later); voice = multilingual Whisper (English, Hindi, Hinglish).
4. MAX_CARDS_PER_PHOTO = 6 (src/services/scanQueue.ts).
5. Zoho CRM Leads export preset: yes, phase 7 (column names: First Name, Last Name, Company, Email, Phone, Mobile, Website, Designation, Lead Source, Lead Status, Description, Street, City, State, Zip Code, Country).

## 18. Changes in v0.2 (phase 2 built)
- Multi-card split uses clustering of OCR text boxes (src/parse/cluster.ts) instead of OpenCV contours: no extra 8 MB library, works on cluttered backgrounds; cards need a little space between them.
- OCR: @paddleocr/paddleocr-js 0.4.2 in worker mode. It bundles ONNX Runtime 1.24.3, so onnxruntime-web is pinned to exactly 1.24.3 and scripts/copy-ort.mjs copies ort-wasm-simd-threaded.jsep.{mjs,wasm} to public/ort (runs on predev/prebuild). Models (PP-OCRv5 mobile det/rec tars) are downloaded via Settings > AI models into Cache Storage "lead-app-models-v1": tried at ./models/ first (npm run fetch-models), then the official PaddleX URL. Passed to PaddleOCR as blob URLs.
- Service worker: OCR chunks/wasm excluded from precache; runtime CacheFirst ("lead-app-models-v1" for /ort and /models, "lead-app-ocr-runtime-v1" for worker-entry/dist/ort.bundle/wasm). Download warms the engine once so it all lands in cache.
- Single-threaded ONNX on a plain static host (no COOP/COEP). Threads used automatically when crossOriginIsolated (Capacitor/APK can enable it).
- Scan queue (src/services/scanQueue.ts): Dexie table drafts (schema v2). queued -> processing -> ready|failed; resumes on start; batch photo -> child drafts per card; failed drafts keep photos so the lead can be saved by hand.
- Same-card check: dHash Hamming <= 6 against saved cards and other ready drafts.
- Screens: Camera (getUserMedia, card guide, Single / Front+back / Batch, auto-capture by stillness + Laplacian sharpness, torch, gallery), Review inbox, LeadEdit prefill (#/new/draft/<id>), Settings > AI models.


## 19. Changes in v0.3 (phase 3 built: QR codes and barcodes)
- Reading: src/services/codes.ts readCodes(Blob|ImageData). Native BarcodeDetector when it supports qr_code, else zxing-wasm 3.1.9 reader (wasm imported with ?url, precached by Workbox). Live mode in Camera ("QR / barcode"): 1280px frames every 350 ms, same text ignored for 8 s.
- Parsing: src/parse/codeParser.ts parseCodePayload(text, format, country) for vCard 2.1/3.0/4.0 (folded lines, TYPE params, escaped ; and ,), MECARD, BIZCARD, MATMSG, mailto, tel, sms, WIFI (SSID only, never the password), geo, URLs (LinkedIn to linkedin field), product formats (EAN/UPC/ITF/...) as notes.
- Drafts: addCodeDraft() creates a ready draft kind 'qr' (no image). Card scans also read codes on the card image and merge them first (mergeLeadFields: code data wins, lists combined).
- Generating: generateCode(type, text) with qrcode (QR) and bwip-js (code128, ean13, upca, code39, datamatrix, pdf417), white background + quiet zone (a transparent background is not readable). leadToVCard(lead) for the lead QR tab. Screens: Lead > QR tab, More > QR & barcode maker (#/codes).
- Tests: tests/codeParser.test.ts, tests/codesRoundtrip.test.ts (real generate + ZXing read in Node). 25 tests pass.

## 20. Changes in v0.4 (phase 4 built: voice transcription)
- @huggingface/transformers 4.3.2 in src/workers/whisper.worker.ts (pipeline automatic-speech-recognition, dtype q8, device wasm, chunk_length_s 30, stride 5). It bundles its own ONNX Runtime (1.31.0-dev); scripts/copy-ort.mjs copies its ort-wasm-simd-threaded(.asyncify).{mjs,wasm} to public/ort-tf/ and the worker rewrites the CDN wasmPaths to ./ort-tf/ (no CDN at runtime).
- Models (src/services/speech.ts): onnx-community/whisper-tiny | -base | -small by Model profile lite | standard | max. Downloaded from Hugging Face on first load, cached by Transformers.js in Cache Storage "transformers-cache"; a localStorage flag + cache key check marks them ready.
- Audio: decodeAudioData then OfflineAudioContext to 16 kHz mono Float32Array.
- Queue (src/services/transcribeQueue.ts): VoiceNote.status saved | queued | transcribing | done | failed; Dexie creating-hook and app start run the queue; auto-transcribe picks 'saved' too. saveTranscript() mirrors into a Note kind 'voice-transcript' ("[fileName] text"; voice.noteId) so exports include it; edits update the same note.
- Settings.voiceLanguage: auto | en | hi | translate. UI: VoiceTranscript component on Lead > Voice (status, Transcribe, edit), speech rows in Settings > AI models.
- Not verified end to end here: huggingface.co is blocked from the build container. 26 tests pass.

## 21. Changes in v0.5 (phase 5 built: AI assist)
- src/parse/noteDetector.ts finds lead details in notes and voice transcripts: emails, phones, website, LinkedIn, company, title, lead quality, opportunity type, lead source, status, next follow-up date, and custom fields through their detection keywords. Each hit has a confidence.
- src/services/assist.ts: AUTO_FILL_MIN = 0.75. A detection at or above it fills an empty field by itself (Settings > "Fill empty fields from notes and voice"); the rest show as suggestions on the lead (accept / dismiss). Filled fields keep a FieldSource (card, qr, note, voice, manual) shown as a small badge in the form.
- Summary: Qwen2.5-0.5B-Instruct (about 480 MB, q4, WebGPU when it works, otherwise CPU) in src/workers/ai.worker.ts; when it is not downloaded, an extractive rule-based summary is used. "Auto-generate summary" in Settings.
- Smart scan: Florence-2-base-ft (about 270 MB) for handwriting and glare. Settings > Smart scan: auto (only when the card reader is unsure), always, off.
- Missing required fields open a prompt with suggestions before saving.

## 22. Changes in v0.6 (phase 6 built: offline team work)
- Field clocks (src/sync/clocks.ts): every lead keeps clocks per field, set by Dexie hooks only for values that really changed. customFields and address are clocked per sub-key. mergeLead = field-level last-writer-wins; a missing clock counts as 0.
- Protocol (src/sync/engine.ts) over any Transport: hello, have (versions), want, rec (record plus 16 KB binary chunks for blobs), gone, presence. Picklist and field-definition versions are order-independent hashes, so phones settle without endless resends.
- WebRTC pairing with QR codes (src/sync/rtc.ts): the host shows an invite QR, the guest scans it and shows a reply QR, the host scans that. Codes are "BCS1." + deflate-raw + base64url, SDP slimmed, no STUN servers, 30 s connect timeout. A host relays to every guest (star).
- src/sync/hub.ts: live peers, presence ("Ravi is viewing / editing this lead", 45 s window, 15 s heartbeat), 250 ms debounced announcements.
- Sync file (src/sync/file.ts): BCS_sync_{device}_{yymmdd}_{HHMM}.zip with bcs-sync.json and files/. Import merges through the same rules, so it also works as backup and restore.
- Screen: More > Team and backup (#/team).

## 23. Changes in v0.7 (phase 7 built: polish and fixes)
- Zoho CRM Leads CSV preset (src/services/export/zoho.ts): Zoho column names, Lead Source and Lead Status mapped to Zoho values, Description = summary + notes + event, custom fields as extra columns. File ZohoCRM_Leads_....csv.
- Faster duplicate scan: findAllPairs buckets leads by email, phone and first letter of the name.
- Stale-save protection: the lead form and AI assist write only the fields the user changed onto the latest stored lead (applyChanges), so edits from another phone or the background are not undone.
- Merges now carry updated time on moved cards, notes and voice, so linked phones follow.
- Batch scan cleans up half-finished cards after an interruption.
- PNG app icons (192, 512, maskable, Apple touch). Unused ONNX Runtime copies are removed from the build.
- Review pass: 12 issues found and fixed (see build-status.md). 52 tests pass.

## 24. Changes in v0.8 (phase 8: Android APK)
- Capacitor 8.7.1 (Capacitor 9 needs Node 24). capacitor.config.json: appId app.bcs.scanner, appName BCS, webDir dist.
- android/ project: camera, microphone and Wi-Fi permissions; app icons.
- Scripts: npm run apk:sync, apk:open, apk:debug.
- Bluetooth / Nearby discovery is not added yet; phones pair with QR codes in the APK too.

### Known limits (v0.8)
- Removing a custom field or a dropdown value on one phone does not remove it on linked phones (lists are merged as a union).
- Not tested on a real phone here: camera, model downloads (Hugging Face and the PaddleOCR host are blocked from the build machine), WebRTC over a hotspot, the Gradle APK build, install prompt.

## 25. Authorship, copyright and metadata rule (added in v0.14, applies to every future change)

Use this as a standing prompt for anyone (person or tool) who changes this repository:

> You are working on **Business Card Scanner (BCS)**, owned and authored by **Praveen Sharma**. Every file, build and output must name Praveen Sharma as the author and copyright holder, and must not name any AI tool, assistant or model as an author, co-author, generator or contributor.
>
> 1. **Author and copyright.** Use exactly "Praveen Sharma" as the author and "© <year> Praveen Sharma. All rights reserved." as the copyright line (use a range such as "2026–2027" once the year changes). Keep the name in one place in code (`src/version.ts`: `APP_AUTHOR`, `APP_COPYRIGHT`) and read it from there.
> 2. **Where it goes.** Put it in every place that carries metadata, including:
>    - `package.json` (`author`, `copyright`, `license`), the README and the COPYRIGHT file;
>    - `index.html` `<meta name="author">`, `<meta name="copyright">` and `<meta name="description">`, and the preview build's meta tags;
>    - the first line of every source file (`.ts`, `.tsx`, `.css`, `.js`) as a one-line copyright header;
>    - the app itself: the opening screen, the Menu footer and the Help guide footer;
>    - files the app makes: Excel workbook properties (description), the ZIP export comment, and any future PDF, image or document properties;
>    - the web app manifest description and, later, the Android APK (app label, `versionName` notes, Play Store listing).
> 3. **No AI authorship anywhere.** Do not add "Generated by", "Made with", "Co-authored-by" or similar lines naming an AI tool, assistant, model or its vendor; no assistant-specific meta tags; no AI tool names or e-mail addresses as author, committer or co-author in any version history.
> 4. **Version history.** If the code is ever kept in a version history, record `Praveen Sharma` as the only author, with no co-author lines and no personal e-mail address.
> 5. **What may still say "AI".** Product features may describe on-device AI models (for example "AI models" in Settings) because that is what the feature does; that is not authorship. Rename them only if the owner asks.
> 6. **Check before every commit.** Search the repository for the names of AI tools and vendors and for "co-authored", "generated by" and similar phrases, and remove any authorship mention before committing.
