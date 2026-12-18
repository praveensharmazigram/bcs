<!-- Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved. -->

# Merge study: Card Scanner v8.0 and Image Sorter v1.16.3 into BCS

Sources read (not changed): `../card_scanner_v8_0.html` (7,257 lines), `../image_sorter_v1_16_3.html` (4,087 lines).
BCS state taken from `CODEMAP.md`, `README.md` (v0.15) and a grep of `src/`.
"Has it" column: **yes** = BCS already does it, **partial** = something similar exists but not the same rules/output, **no** = missing.

Key facts up front:
- Card Scanner is a **Claude artifact app**, not offline. Every card is read by **one online call per photo** to `https://api.anthropic.com/v1/messages`, model `MODEL = 'claude-sonnet-4-6'`, `max_tokens: 1200`, image resized to 1400 px JPEG q0.85, prompt `EXTRACTION_PROMPT`. Storage is `window.storage` (the Claude account's artifact storage), not IndexedDB. Photos are never stored, only held for the session.
- Card Scanner does **not** parse Cliq chat text. A Cliq channel export arrives as a ZIP of images plus a separate **"GFF report" CSV/XLSX** (made by another tool, named after the channel). The CSV carries the message data (sender, time, description, lead quality...). See section 3.
- BCS reads cards **on the phone** (PaddleOCR + rule parser, Florence-2 fallback). Card Scanner's quality comes from the LLM; BCS must replace that with its local pipeline (or an optional online mode, which breaks the offline rule in `CLAUDE.md`).

---

## 1. Card Scanner feature inventory

### A. Input and import
| # | Feature | What it does | BCS has it |
|---|---|---|---|
| 1 | Batches | Named batches (`knownBatches`), create / rename / delete, active batch, "All batches" scope shared by Summary, Results and every export (`batchScope`). | no (BCS has events, not batches) |
| 2 | Batch cap and spill | `MAX_CARDS_PER_BATCH = 200`; extra photos go to new batches "Name (2)", "Name (3)" (`spillIntoNewBatches`), capacity pill green/amber/red. | no |
| 3 | Drop router | One dropzone takes photos, ZIPs, a report CSV/XLSX, a CRM accounts file; drops are serialised (`routeDrop` / `dropChain`). | no |
| 4 | ZIP expansion | `expandZips` (JSZip) pulls every image out of a ZIP; non-images skipped with a toast. | no (BCS imports a sync/backup ZIP only) |
| 5 | Magic-byte sniffing | `sniffImageType` reads the first 16 bytes (`MAGIC_SIGNATURES`: jpg, png, gif, webp, bmp, heic brands) so Cliq files named `media` with no extension still load; correct MIME set on the File. | no |
| 6 | Extension repair | `nameForSniffedType` only ADDS a missing extension, never renames a wrong one (keeps the CSV `file_name` join working); duplicate names become `media (2).png`. | no |
| 7 | HEIC decode | `heicToJpegFile` via libheif-js (CDN, several fallbacks) then heic2any; original HEIC kept for backup (`_heicOriginal`). | no (grep: no "heic" in src) |
| 8 | Same-photo check | `photoFingerprint` = size + FNV hash of first and last 64 KB. Same batch: not queued again / "Already filed". Other batch: queued but marked "Also in another batch". | partial (`findSameCard` uses dHash on the scan) |
| 9 | Report import | CSV/XLSX dropped with (or inside) the ZIP is parsed (`readSheetFile`, SheetJS), held per batch (`heldReports`, saved), batch named after the report (`batchForReport`). | no |
| 10 | Import audit | `auditImport` checks the report has report columns (`REPORT_HINT_COLS`), a file-name column, how many rows match a photo (strict / loose), orphan photos, rows sharing a file name. | no |
| 11 | ZIP named batch | A lone images ZIP names an empty batch after itself (`batchForZip`). | no |
| 12 | Lead Source box | Required, default `Event`, remembered, stamped on each card at processing time (`currentLeadSource`). | partial (lead `source` field, Settings defaults) |
| 13 | Event Name box | Default `GFF2026`; the box value wins over the card in display and export (`displayValue` for `event_name`). | yes (current event in Settings) |
| 14 | CRM accounts list | Drop a file with "account" in its name (JSON, XLSX, CSV); column found by `ACCOUNT_NAME_HEADERS`; de-duplicated and stored (`crm_accounts`). | no |

### B. Reading the card (OCR / vision)
| # | Feature | What it does | BCS has it |
|---|---|---|---|
| 15 | Claude vision extraction | `extractOne(base64)` POSTs `{model:'claude-sonnet-4-6', max_tokens:1200, messages:[image(base64 jpeg), text(EXTRACTION_PROMPT)]}`; strips ```json fences, `JSON.parse`. No API key header (runs inside a Claude artifact). | partial (local PaddleOCR + `cardParser.ts`; Florence-2 for hard cards) |
| 16 | Prompt schema | One JSON object: `source_type, event_name, first_name, last_name, job_title, department, company, email_1, email_2, phone_1..3, website, address, city, state, country, social_handles, certifications_or_qualifications, tagline_or_slogan, other_details, comment, confidence`. | partial (BCS parses most; no department, tagline, certifications, comment split) |
| 17 | Source type | `card` / `handwritten` / `badge`; any event name on the image forces `badge`. Shown as Card / Handwritten Paper / Event Badge. | no |
| 18 | Several people on one photo | Model may return `{"contacts":[...]}`; each becomes a row on the same image, `contact_index` / `contacts_total`, "1 of 2", always flagged for review. Prompt forbids copying values between people. | partial (Batch mode cuts up to 6 cards by `cluster.ts`; no "n of m" link) |
| 19 | Handwritten notes | Extra handwriting on a printed card goes to `comment`, kept apart from fields. | partial (Florence-2 reads handwriting, no separate comment) |
| 20 | Confidence and review flag | `confidence` high/low normalised; `needs_review = confidence !== 'high'`; low only for unreadable core details, not missing optional fields. | partial (per-field confidence, `readerUnsure`) |
| 21 | QR decode | jsQR on the full-resolution original, in parallel with the API call; raw text kept in `qr_code_data` on the first contact only. | yes (`codes.ts`, ZXing / BarcodeDetector) |
| 22 | QR routing | `parseQrPayload` (vCard, MECARD, mailto, tel, URLs); `applyQrToFields` fills only empty fields, LinkedIn vs website by host, phone compared by national key; disagreements noted and flagged. | yes (QR details used first, `codeParser.ts`) |
| 23 | Blur check | `detectBlur`: edge variance on a 200 px grey copy, < 180 adds "Image looks blurry/low-detail". | partial (sharpness for auto-capture in `Camera.tsx`, not on imported photos) |
| 24 | Retry and rate-limit handling | Concurrency 3; "concurrent slots" retried 4 s / 8 s + jitter; 5xx retried 2 / 6 / 15 s; rate limit fails at once with reset time (`parseResetTime`); 5 server errors in a row stop the run (`SERVER_FAILURE_LIMIT`). | n/a offline (BCS queue has retry) |
| 25 | Run control | Run extraction, Stop, Resume all batches, Retry one, Retry all failed, progress bar and timer per batch. | partial (`scanQueue.ts` resume / retryFailed) |

### C. Field cleaning rules
| # | Feature | What it does | BCS has it |
|---|---|---|---|
| 26 | Phone cleaning | `cleanPhoneNumber`: `+CC rest` ("+91 9810011111"), `00` prefix = international, "(0)" dropped, ext kept ("ext 214", also Loc./x/#), > 15 digits or < 6 left as printed; two numbers kept as "a / b" (`cleanPhoneField`). Idempotent, applied again on display. | partial (`normalizePhone`, own format) |
| 27 | Country code from country | `withCountryCode` adds a code only when the digit count matches `DIAL_CODES_RAW` lengths (~80 countries); fixes "91-22-61285900" missing "+"; Italy keeps leading 0; otherwise note "country code not added" and review flag. | partial (default country from Settings) |
| 28 | Same number twice | `dedupePhones` via `nationalPhoneKey` (strip CC and trunk 0), closes gaps. | no |
| 29 | Extension to Additional Phone | `extensionToAdditionalPhone` moves "ext 1302" into `phone_3` when empty. | no |
| 30 | State/country check | `GEO_MAP_RAW` (~250 countries, ~4,000 states), `COUNTRY_ALIASES` (usa, uk, uae...); `verifyStateCountry` writes a suggestion, never corrects. | no |
| 31 | Postcode in State | `looksLikePostcode` (`POSTCODE_SHAPES`), then `stateFromAddress` (only if exactly one state found) else clear, with a note. | no |
| 32 | City from address | `cityFromAddress`: drop postcode, state, country, numbered and `STREET_WORDS` parts, take last; noted "please check". | partial (address parse in `cardParser.ts`) |
| 33 | LinkedIn out of Social | `moveLinkedInOutOfSocial` moves a linkedin.com / lnkd.in token to `linkedin_url`. | yes (LinkedIn parsed to its own field) |
| 34 | Non-string values | `toFieldText` turns arrays/objects from the model into text. | n/a |
| 35 | Suggestions log | Every automatic change or doubt is written into `suggestions` ("; " joined), never silent. | partial (assist suggestions on a lead) |
| 36 | Tidy button | Runs 26-33 over the batch on copies, shows counts, confirm, Undo; skips hand-edited cards. | no |

### D. Duplicates
| # | Feature | What it does | BCS has it |
|---|---|---|---|
| 37 | Email/phone duplicates | `emailIndex` / `phoneIndex` (Maps); phone key = digits, last 10, min 7; across all batches; BOTH cards flagged, note names the others ("Possible duplicate email of batch/file"). Nothing merged. | yes (`dup.ts`: exact blocked, strong warned, merge with log) |
| 38 | Manual duplicate override | Editing Duplicate sets `duplicate_by_hand`, kept through recomputes. | partial (dismiss in Duplicates screen) |
| 39 | Unique contact identity | `identityKey`: email, else phone, else name+company, else file. Used for summary counts. | partial |

### E. Account matching (Zoho Accounts)
| # | Feature | What it does | BCS has it |
|---|---|---|---|
| 40 | Company to account match | `matchCompanyToAccounts`: tier 1-2 `accountKey` (loose text, & to and, legal suffixes `ACCOUNT_LEGAL_SUFFIX` removed), tier 3 no spaces, tier 4 Levenshtein `similarityPct` on keys sharing first 4 chars; >= 95 strong, >= 85 weak (both "Existing Account" + Needs Checking), else "New Account"; 70+ near miss noted. | no |
| 41 | Match columns | `match_account_name`, `match_percent`, `match_status`, `match_needs_checking`, `match_notes`; auto on new cards, "Match to accounts" button with confirm + Undo. | no |

### F. Review and edit UI
| # | Feature | What it does | BCS has it |
|---|---|---|---|
| 42 | Results table | All columns, sticky header, sort by any column, search all fields (debounced), CRM column names on screen (`columnLabel`). | partial (Leads list with search/filter) |
| 43 | Status chips | done, needs review, failed, possible duplicate, new account, match to check, edited by hand, handwritten, badge. | partial (Leads filter chips) |
| 44 | Card popup | Grouped fields (`COL_GROUPS`), image pane with zoom/pan at full resolution, prev/next with arrow keys over the filtered list, full screen, delete card. | partial (Review / Lead page) |
| 45 | Edit | All fields except `UNEDITABLE_FIELDS`; source type select, "still needs review" checkbox; phones re-cleaned; failed card filled by hand stops being failed; `edited_at` stamp; duplicates recomputed; Undo toast 5 s. | yes / partial (edit sheets, no undo) |
| 46 | File list | Per-photo status (queued, processing, done, review, failed, skipped), thumbnail, retry, remove. | partial (Review queue) |

### G. Summary
| # | Feature | What it does | BCS has it |
|---|---|---|---|
| 47 | Summary model | `computeSummary` + `summaryModel`: tiles for Uploads (uploaded, processed, failed, skipped, queued, in progress), Cards filed (rows, extracted OK, needs review, failed, flagged, low confidence, QR decoded, handwritten note), Contacts (unique contacts, duplicates, unique companies/emails/phones, shared images), CRM accounts (existing, new, to check); bars By source type, confidence, review status, Flags raised (`flagCategories`, 14 categories), By batch, By country. | partial (Reports: KPIs, charts, filters) |
| 48 | Drill-down | Clicking a tile or bar filters Results to exactly those rows (`registerDrill`). | no |
| 49 | Summary outputs | Copy text, PNG (canvas drawing, `drawSummaryImage`), Excel (summary alone), and a Summary sheet inside every contacts Excel. | partial (Reports CSV/Excel; no PNG) |

### H. Exports
| # | Feature | What it does | BCS has it |
|---|---|---|---|
| 50 | CRM-template Excel/CSV | Columns lead with `CRM_TEMPLATE` (section 2), then app columns (red header), then unknown extra keys. ExcelJS styled (CDN) with SheetJS fallback; CSV with BOM, CRLF. | partial (`zoho.ts` preset, different columns) |
| 51 | Stable Record Id | `leadId(r)`: FNV-style hash of batch, file, contact index, email, first name -> `LD-XXXXXXXXXXXX`, same every export. | partial (BCS lead IDs are stored, not exported as "Record Id") |
| 52 | Lead Status / Quality rules | `LEAD_SOURCE_RULES` maps 21 lead sources to [Quality, Lead Status], e.g. Event -> Warm / Marketing Engaged, Book A Demo -> Hot / Marketing Qualified. Unknown source -> blank. | no (`ZOHO_SOURCE`/`ZOHO_STATUS` are different, generic) |
| 53 | Picklist cleaning | `cleanToChoice` for `QUALITY_CHOICES` (Hot, Warm, Cool, Dead), `ASSOCIATION_CHOICES` (Direct Client, Partnership), `cleanProducts` for `PRODUCT_CHOICES` (PreScreening.io, Transact Comply, Entity Hero, Fraud Fighter), unknown -> blank. Hard-coded (BCS rule: must come from Settings picklists). | partial (BCS picklists exist) |
| 54 | Merge & export | Left-join a report/spreadsheet onto the batch: pick card column + file column; tiers exact, loose (`looseKey`, mojibake repair, NFKC, all spaces), Cliq prefix (`cliqTailKey`), bare; then time pairing (section 3). Output: template block, Image Name, Merge Match (Exact / Cleaned / Cliq name / Stripped / By time sent), report columns (green header), rest; unmatched cards shaded red; sheets Contacts + Summary + "Unmatched from file". Export only, nothing saved. | no |
| 55 | Note from Cliq | Template `Note` = "Cliq Comments: " + report `description`; Quality / Type of Association / Product Mentioned taken from report `lead_quality`, `engagement_type`, `product_mentioned`. | no |
| 56 | vCard export | `.vcf` v3.0: N, FN, ORG, TITLE, EMAIL, TEL, URL, X-SOCIALPROFILE, ADR, CATEGORIES (lead source, event), X-LEAD-SOURCE, NOTE with the rest. | no (vCard only as a QR code on the lead) |
| 57 | Zoho attachments ZIP | `Data/attachmentfile_attachmentfile.csv` (Attachment ID, Parent ID = Record Id, File Name; BOM) + `Attachments/<photos>`; shared photo written once, unique Attachment IDs. | no |
| 58 | Backup ZIP | Photos (original HEIC), report CSV, `extracted_cards.csv`, `backup_info.txt`; one folder per batch on "All batches". Dropping it back re-queues photos and re-holds the report. | partial (BCS backup/sync ZIP of the whole DB) |
| 59 | File naming | Every export asks for a name (`askFilename`), default includes batch slug, extension kept. | partial |

### I. Other
| # | Feature | What it does | BCS has it |
|---|---|---|---|
| 60 | Storage meter | Estimates storage use, warns at 80 % / 95 %; save retried once and said out loud. | partial (storage status in `share.ts`) |
| 61 | Clear all + Undo | Clears cards and batches, Undo restores cards (not photos). | partial (`ResetPanel.tsx`) |
| 62 | Field parity check | `verifyFieldParity`: table, popup and exports built from one `COLS` list. | yes (`columns.ts`) |
| 63 | Help panel | Long "How this works" section. | yes (Help screen) |

---

## 2. Master file columns and Zoho Leads mapping

### 2a. Export column order (Excel, CSV, backup `extracted_cards.csv`, merged sheet)
Template block (`CRM_TEMPLATE`, 31 columns, header text exact):

| # | Header | Source in Card Scanner |
|---|---|---|
| 1 | Sr No | row position + 1 |
| 2 | Record Id | `leadId(r)` -> `LD-` + 12 chars |
| 3 | First Name | `first_name` |
| 4 | Last Name | `last_name` |
| 5 | Lead Name | first + " " + last |
| 6 | Created Time | export time `YYYY-MM-DD HH:MM:SS` (`stampThisExport`), same for every row |
| 7 | Title | `job_title` |
| 8 | Email | `email_1` |
| 9 | Secondary Email | `email_2` |
| 10 | Mobile | `phone_1` (cleaned) |
| 11 | Phone | `phone_2` (cleaned) |
| 12 | Lead Owner Email | always blank |
| 13 | Company | `company` |
| 14-18 | Matched Account Name, Match %, Account Status, Needs Checking, Match Notes | match columns (red header: app-only, Zoho will not import) |
| 19 | Website | `website` |
| 20 | Lead Source | `lead_source` (default Event) |
| 21 | Lead Status | `LEAD_SOURCE_RULES[source][1]` |
| 22 | Quality | report `lead_quality` cleaned, else `LEAD_SOURCE_RULES[source][0]` |
| 23 | Type of Association | report `engagement_type` cleaned |
| 24 | Product Mentioned | report `product_mentioned` cleaned, "; " joined |
| 25 | Event Name | Event Name box, else card |
| 26 | Personal LinkedIn | `linkedin_url` |
| 27 | City | `city` |
| 28 | State | `state` |
| 29 | Country | `country` |
| 30 | Note | "Cliq Comments: " + report `description` (merge only) |
| 31 | Description | `Other details: … | Comment: … | Tagline: … | Social: … | Certifications: …` (empties skipped) |

App block after it (red headers, labels from `COLS`): Batch, Department, Additional Phone (`phone_3`), Address, QR Code, Other Details, Comment, Tagline, Social, Certifications, Source Type, Image Name (`source_file`), Contacts On Image, Duplicate, Need Review, Confidence, Suggestions, Status (Failed / Needs review / Extracted OK), Edited By Hand; then any unknown keys found on records.
Merged sheet only: Image Name and Merge Match move to just after Description, followed by the report's own columns (green header), then the app block.

### 2b. Card Scanner -> Zoho CRM Leads (standard field names)
Mapped by header name for a Zoho Leads import: First Name, Last Name, Title, Email, Secondary Email, Mobile, Phone, Company, Website, Lead Source, Lead Status, City, State, Country, Description, Created Time, Record Id (used as the record key for the attachments ZIP).
Org custom fields the template assumes exist in Zoho: Lead Name, Lead Owner Email, Quality, Type of Association, Product Mentioned, Event Name, Personal LinkedIn, Note.
Not sent: Street / Zip Code (address only in the app block), Salutation.

### 2c. BCS today (`services/export/zoho.ts`)
Salutation, First Name, Last Name (falls back to full name / company / lead ID), Company, Title, Email, Secondary Email, Phone, Mobile, Website, Lead Source (`ZOHO_SOURCE`: Event -> Trade Show), Lead Status (`ZOHO_STATUS`: New -> Not Contacted), Street, City, State, Zip Code, Country, Description (summary + notes + "Met at"), then leadId, leadQuality, opportunityType, eventName, linkedin, tags, cardFiles, createdAt, createdBy, custom fields.
Gaps against Card Scanner: no Record Id / Lead Name / Created Time / Lead Owner Email / Quality / Type of Association / Product Mentioned / Personal LinkedIn / Note headers; Lead Source values differ (Card Scanner keeps "Event", BCS maps to "Trade Show"); no source -> Status/Quality rule table. Recommend a second preset ("Zoho Leads – org template") built from Settings, not hard-coded.

---

## 3. How Card Scanner reads the Cliq export

1. **Two files, one drop.** The owner drops the Cliq images ZIP and the "GFF report" (CSV or XLSX, `SHEET_RE`) together, or a ZIP that contains the report (`sheetInsideZip`, ignoring our own `extracted_cards.csv`). The report makes a new batch named after the report file (`batchForReport`) and is held for that batch (`heldReports[batch]`), including spill-over batches.
2. **Images.** `expandZips` opens the ZIP with JSZip and judges every entry by its bytes, not its name. Cliq writes each file as
   `<message timestamp ms>_<message id>_<original name>`, e.g. `1788932731254_45175986265_media.png`; pasted photos are often just `media` with no extension, and names lie (`IMG_4460.HEIC` that is a JPEG).
3. **Message data comes from the report, not from chat text.** Expected columns (`REPORT_HINT_COLS`): `sender`, `time`, `file_name`, `file_type`, `description`, `task_assigned`, `product_mentioned`, `lead_quality`, `engagement_type`. File-name column found by `FILENAME_COL_RE` (file name / filename / image / photo / picture / scan).
4. **Tying an image to its message (Merge & export, `computeMerge`).** Card column `source_file` vs report `file_name`, tiers in order, first hit wins, a tier that maps two report rows to one key refuses to answer:
   - `exact` (trim, lower case);
   - `loose` (`looseKey`: mojibake repair, NFKC, zero-width removed, every space type collapsed, smart dashes/quotes);
   - `cliq` (`cliqTailKey`: strip `CLIQ_PREFIX = /^(\d{10,16})_(\d+)_/`, then loose);
   - `bare` (letters and digits only).
   Then **time pairing** (`pairByTimestamp`) for cards still unmatched that share a post-prefix name (e.g. many `media.png`): photo time = prefix ms (`cliqTimestamp`, sanity range 2000-2100), report time = `time` column (`reportTimeMs`: Date, Excel serial, or bare "14:32" / "2:32 PM" anchored to the photo's day); closest pairs first, refused if more than `TIME_MATCH_TOLERANCE_MS` = 5 min apart.
5. **What travels from the message.** `description` -> Note ("Cliq Comments: …"); `lead_quality` -> Quality; `engagement_type` -> Type of Association; `product_mentioned` -> Product Mentioned. `sender`, `time`, `task_assigned`, `file_type` are copied as plain report columns into the merged sheet only; **sender is not mapped to Lead Owner Email** (that column stays blank).
6. **Checks.** `auditImport` reports at import time how many rows/photos line up; the merge preview and the merged file record the tier per row (Merge Match) and list unmatched report rows on a second sheet.

For BCS: the zip import, prefix parsing and report join are pure JavaScript and work offline. A BCS version could also read the timestamp prefix to set `createdAt` and, if the owner wants, map `sender` to Created By / Lead Owner via the team list.

---

## 4. Image Sorter inventory (optional features)

What it is: drop loose images / ZIPs / nested ZIPs (Cliq export included); each image is sorted into a bucket ZIP (`business_cards`, `event_badges`, `whatsapp_chats`, `phone_contacts`, `handwritten`, `unclassified`, plus `heic_files` and `rejected_on_upload`), visual duplicates of cards/badges set aside. It never reads content. Classification is one Claude call per image (`claude-sonnet-4-6`, `max_tokens 1000`, `CLASSIFY_PROMPT`, reply whitelisted to `category`, `confidence`, `reason` by `sanitiseClassification`). Session only, no storage.

| # | Feature | Offer in BCS? | Reason |
|---|---|---|---|
| 1 | Nested ZIP intake (`expandZip`, up to 4 deep), junk filter (`__MACOSX`, `.DS_Store`, `Thumbs.db`) | **Yes** | Needed anyway for Cliq ZIP import; cheap. |
| 2 | Magic-byte sniff + `repairName` (add missing extension) | **Yes** | Same need as Card Scanner #5-6; share one helper. |
| 3 | HEIC decode (libheif, then heic2any) | **Yes (bundled, not CDN)** | iPhone photos; must ship the WASM locally to stay offline. |
| 4 | SHA-256 exact duplicate on drop (`sha256Hex`, "Re-dropped" bucket) | **Yes** | Stops paying for the same photo twice; complements BCS dHash. |
| 5 | dHash duplicates with rotations (90/180/270), tiers exact / near <= 8 / weak 9-14, keeper = highest resolution, dismiss group | **Yes, as an option** | BCS already has `dhash.ts`; adding rotation + tiers + keeper improves "same card" grouping before OCR. |
| 6 | Rules classifier (`classifyByRules`: WhatsApp file names, exact phone-screen resolutions + no camera EXIF) | **Yes, as an option** | Offline, free, lets BCS skip non-card images (chat screenshots) from a Cliq dump. |
| 7 | AI image-type classifier (online Claude) | **Option, off by default** | Breaks offline rule; a local alternative is Florence-2 caption or a tiny classifier. |
| 8 | Mode switch: Rules + AI / Rules only / Manual | **Yes** | Maps well to BCS Settings (offline default = Rules only). |
| 9 | Confidence floor 0.60, badge below 0.75, suggested category kept | Yes with #7 | Only meaningful with a classifier. |
| 10 | Grid of tiles with per-tile category dropdown, multi-select (shift) + bulk category | **Yes** | Fast triage screen before scanning a big import. |
| 11 | Lightbox with prev/next | Partial | BCS has a card gallery; reuse. |
| 12 | Bucket ZIP outputs (one ZIP per kind, split at 1.5 GB, `duplicates_cards_badges.zip`, README.txt) | **No** | BCS's goal is leads, not sorted ZIPs; keep only "export the non-card images" if asked. |
| 13 | Separate HEIC bundle | No | Only useful for feeding Card Scanner. |
| 14 | Cost / time estimate before run (`showEstimate`, token figures) | No | No API cost in offline BCS; a simple "n photos, ~m minutes" is enough. |
| 15 | Pause when tab hidden (`awaitVisible`), stop / resume, retry failed, circuit breaker | Partial | BCS queue already resumes; pause-on-hidden is worth copying for long imports. |
| 16 | Concurrency slider 1-6 | No | Local OCR runs in one worker; not useful. |
| 17 | Memory warning (4 GB) and big-run confirm (1,000) | **Yes** | Phones run out of memory on large Cliq dumps. |
| 18 | Reconciliation strip (every file accounted for: sorted + duplicates + skipped + errors) | **Yes** | Good for import trust ("312 in, 312 accounted for"). |
| 19 | summary.csv / summary.xlsx per file, PNG chart (html2canvas) | No | Per-file technical report; BCS Reports covers leads. |
| 20 | Theme/bucket parity self-checks | No | Internal to that app. |

---

## 5. Top 10 Card Scanner features missing or partial in BCS (ranked)

| Rank | Feature | Status | BCS files to touch |
|---|---|---|---|
| 1 | **Cliq ZIP + report import** (zip expansion, magic-byte sniff, extension repair, report held per import, `auditImport`) | no | new `src/services/importCliq.ts`, `src/utils/image.ts`, `src/ui/screens/Camera.tsx` or a new Import screen, `src/services/scanQueue.ts` (`enqueueScan`), `src/db/schema.ts` / `types.ts` (import / batch record) |
| 2 | **Join image to Cliq message** (prefix strip, 4 tiers, 5-min time pairing) filling note, quality, association, products, sender | no | `importCliq.ts`, `src/db/types.ts` (lead source file, Cliq message id/time, sender), `src/parse/noteDetector.ts`, `src/services/assist.ts` |
| 3 | **Zoho Leads org template export** (exact 31 headers, stable Record Id, Lead Name, Created Time, Note, Description join, red app columns) | partial | `src/services/export/zoho.ts`, `columns.ts`, `xlsx.ts`, `csv.ts`, `src/ui/screens/ExportScreen.tsx`, `src/services/settings.ts` |
| 4 | **Lead Source -> Status/Quality rule table + picklist cleaning** (from Settings, not hard-coded) | no | `src/services/settings.ts`, `src/db/types.ts` (Picklist), `zoho.ts`, `src/ui/screens/SettingsScreen.tsx` |
| 5 | **Zoho attachments ZIP** (`Data/attachmentfile_attachmentfile.csv` + `Attachments/`, Parent ID = Record Id) | no | `src/services/export/index.ts`, `zoho.ts`, `ExportScreen.tsx` |
| 6 | **CRM accounts match** (load Accounts export, tiered + fuzzy match, Existing / New / Needs checking) | no | new `src/services/accounts.ts`, `src/utils/jaroWinkler.ts` (or Levenshtein), `src/db/schema.ts` (kv), `LeadDetail.tsx`, `LeadsList.tsx` chips, `zoho.ts` |
| 7 | **Phone/geo tidy** (country code by length table, same-number dedupe, ext to additional phone, state-country check, postcode out of State, city from address) with notes | partial | `src/services/normalize.ts`, `src/parse/cardToLead.ts`, `src/parse/dictionaries.ts` (geo + dial tables), `src/services/missing.ts`, `tests/` |
| 8 | **Bulk review grid with status chips and prev/next walk** (needs review, failed, duplicate, edited, source type; arrow keys; zoom image; undo on edit) | partial | `src/ui/screens/Review.tsx`, `LeadsList.tsx`, `LeadEdit.tsx`, `src/db/repos/leads.ts` |
| 9 | **Source type + several people per photo** (card / handwritten / badge, "1 of 2" rows on one image, badge event name, handwritten comment kept apart) | partial | `src/parse/cardParser.ts`, `src/parse/cluster.ts`, `src/services/scanQueue.ts`, `src/workers/ai.worker.ts`, `src/db/types.ts` |
| 10 | **Batch summary with drill-down and PNG** (uploaded / processed / failed / skipped, flags raised by category, unique contacts/companies, by country; tap a number to filter) | partial | `src/ui/screens/Reports.tsx`, `src/parse/summary.ts`, `LeadsList.tsx` (filter from route) |

Also worth noting (not in the top 10): HEIC decode (bundled WASM) and vCard file export are both missing and small.
