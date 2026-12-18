# BCS code map

Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.

## Start-up
| File | What it does |
|---|---|
| `index.html` | Page shell and the animated opening screen (splash) |
| `src/main.tsx` | Real app entry: service worker, settings, queues, backup watch, alerts |
| `src/demo/main.tsx` | Preview entry: in-memory database with sample data (`npm run build:demo`) |
| `src/App.tsx` | Routes, bottom tab bar, Scan sheet, Bit, toasts, tap feedback |
| `src/version.ts` | App version, author and copyright (one place) |

## Data (`src/db`)
| File | What it does |
|---|---|
| `schema.ts` | Dexie (IndexedDB) tables: leads, cards, notes, voice, fieldDefs, picklists, dupLog, drafts, kv, settings |
| `types.ts` | Record types (Lead, Card, Note, VoiceNote, CustomFieldDef, Picklist, Settings, Draft…) |
| `repos/leads.ts` | Save, update, merge and delete leads; keeps keys, missing fields and file names right |

## Reading cards, codes and notes (`src/parse`, `src/services`, `src/workers`)
| File | What it does |
|---|---|
| `services/scanQueue.ts` | Background queue: photo → turn upright → crop to card → OCR → parse → Review draft |
| `services/autoLead.ts` | v0.15: read scans become leads by themselves; unreadable / duplicate ones wait in Review with a reason |
| `ui/components/Combo.tsx` | v0.15: searchable dropdown and 2–4 value tap buttons (QuickPick) |
| `services/ocr.ts` | PaddleOCR (PP-OCRv5 mobile) in a worker |
| `services/localAi.ts`, `workers/ai.worker.ts` | Smart scan (handwriting) and summaries on the phone |
| `services/speech.ts`, `workers/whisper.worker.ts`, `services/transcribeQueue.ts` | Voice notes to text (Whisper) |
| `services/models.ts` | One-time model downloads and cache |
| `parse/cardParser.ts` | Card text → name, title, company, phones, emails, website, address |
| `parse/cluster.ts` | Groups text into separate cards (batch photos, crop to card) |
| `parse/codeParser.ts`, `services/codes.ts` | QR / barcode read and make (vCard, MECARD, URLs, product codes) |
| `parse/noteDetector.ts`, `services/assist.ts` | Finds lead details in notes and transcripts; fills or suggests |
| `services/normalize.ts` | Phone, email, website and name formatting |
| `services/dup.ts`, `utils/jaroWinkler.ts`, `utils/dhash.ts` | Duplicate leads and same-card photos |
| `services/leadId.ts` | Lead IDs and card / voice file names |
| `services/learn.ts` | Learns corrections and frequent values on the phone |

## Export, backup and alerts (`src/services`)
| File | What it does |
|---|---|
| `export/*` | CSV, Excel (ExcelJS), ZIP with card images, Zoho CRM preset |
| `backup.ts`, `share.ts` | Backup file (optional password), restore, reminders, storage status |
| `notify.ts`, `alerts.ts`, `followUp.ts` | Notifications: backups due, scans done, teammates, follow-ups |
| `install.ts`, `online.ts` | Install prompt and online / offline state |

## Team sync (`src/sync`)
| File | What it does |
|---|---|
| `engine.ts` | Sync protocol between two phones (have / want / rec) and merging records |
| `clocks.ts` | Field-level clocks for leads (last writer wins per field) |
| `lists.ts` | Dropdown values and custom fields, including removals (v0.15) |
| `rtc.ts`, `hub.ts` | WebRTC pairing by QR code, mesh of phones, presence |
| `file.ts` | Sync / backup file (zip) |

## Screens and look (`src/ui`)
| File | What it does |
|---|---|
| `screens/*` | Home, Leads, Lead detail / edit, Camera, Review, Cards, Duplicates, Export, Reports, Team, Backup, Profile, Help, Settings, Code maker |
| `components/BitFab.tsx`, `components/Buddy.tsx`, `bit.ts`, `speech.ts` | Bit the buddy bot: draggable button, chat, spoken tips |
| `components/FollowUpSheet.tsx` | Quick step after each scan (quality, type, note, voice) |
| `components/ThemePicker.tsx`, `look.ts` | Themes (Light default, Dark, Neon Grid) and look settings |
| `feedback.ts` | Tap sound and vibration (v0.15) |
| `styles.css` → `theme.css` → `shell.css` → `plain.css` → `v14.css` | Styles, loaded in this order |
| `router.ts` | Hash router (`#/leads`, `#/lead/<id>`, `#/camera/single`…) |

## Other folders
| Folder | What it holds |
|---|---|
| `tests/` | Vitest unit tests |
| `scripts/` | Build helpers (`copy-ort`, `fetch-models`) and phone testing (`phone`, `phone-usb`, `lan-cert`, `web`) |
| `public/` | Icons and the notification part of the service worker |
| `android/` | Capacitor Android project (APK, later) |
| `docs/` | Build spec and the HTML guide |
| `tools/` | Android platform-tools (adb) for USB testing, unpacked on first use |
