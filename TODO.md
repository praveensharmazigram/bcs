# BCS: task queue

Requests waiting to be built, in the order they came in. Move an item to the README "What's new" list once it ships.

## Start here next time (paused 2026-12-21 at v0.38)
- Everything built so far is pushed and live. Nothing is half-done.
- Next: **UI review and fixes** (a UI designer flagged many issues, owner 2026-12-21): go screen by screen on a phone, list every issue, fix them. Then **P1 app performance**. Measure on a low-end Android phone first (app start, camera open, photo to lead, list scrolling, export), then fix the slowest step.
- After that: card reading closer to Claude vision (94% now). Rules come only from the card itself, never fixed card details.
- Reading bench: dev server, then /bench/index.html (add ?degrade=blur or ?degrade=dark); offline re-score: npx vitest run bench/offline.test.ts.

## Planned (will do later) - status at v0.38, 2026-12-21
One list of everything still open. Details are in the sections below. Nothing here is built until the owner says.

| # | Item | Status | Section below |
|---|---|---|---|
| UI | **UI review**: a UI designer says the UI has many issues; review every screen on a phone, list the issues, fix them | Planned, next | v0.37 |
| DEL | **Deleted data still kept in storage** (owner, 2026-12-21): deleting a lead only marks it deleted; its card photos, voice notes and notes stay. Free the space (photos, audio, scan drafts) while keeping a small delete marker so team sync still works; show storage used before and after | Planned | Deleted data |
| P1 | **App performance first** (owner, 2026-12-21): fast start, fast scan-to-lead, smooth screens on low-end phones; measure, then fix the slowest parts | Planned, next | Performance |
| 1 | Card reading as good as Claude vision, offline (now 94% on 29 real cards, was 53%); rules come only from the card itself, never fixed card details (owner rule) | In progress | v0.17; Card Scanner merge: agreed scope |
| 2 | Hybrid reader: card text to a small offline language model with the Card Scanner rules (about 1 GB) | Will do later | v0.17 |
| 3 | "Max" reading: bigger vision model as an optional download for strong phones | Will do later | v0.17 |
| 4 | Weak spots: job titles, company, city, event badges done v0.21; two people on one card done v0.24; blurry and dark photos better v0.30 (blur 53 to 57%, dark 83 to 85%); very blurry emails still weak | Partly done | v0.17 |
| 5 | All Card Scanner features in BCS (master files, summary; Cliq zip flow not needed, owner 2026-12-21) | Done: summary, contacts file, master columns done v0.23; several people per photo done v0.24; source type and confidence done v0.25; summary picture and card photos ZIP done v0.26 | Merge Card Scanner |
| 6 | Image Sorter features as options (app-wide and per user) | Planned | Merge Card Scanner |
| 7 | End result into Zoho CRM Leads module | Planned | Merge Card Scanner |
| 8 | Online when available (better reading), offline always | Planned | Merge Card Scanner |
| 9 | Team offline nearby: check sync holds for 5-10 phones | Done v0.22 (tested: 10 phones in a line) | Merge Card Scanner |
| 10 | Team reports across linked phones | Done v0.22 | Merge Card Scanner |
| 11 | Optional online reading with an Anthropic API key (only if the owner gets one) | On hold | Card Scanner merge: agreed scope |
| 12 | Push leads to Zoho through a web form (plan in docs/plan-zoho-webform.md) | Plan only, build when asked | Zoho web form push |
| 13 | Profile photo on the first-run Welcome screen | Done v0.20 | v0.17 |
| 14 | Setup: one section for About and Help | Done v0.20 | Setup layout |
| 15 | Setup: all sections visible (last 3 are collapsed now) | Done v0.20 | Setup layout |
| 16 | Nova: slightly stronger shadow | Done v0.20 | Setup layout |

## Deleted data (owner, 2026-12-21)
- [ ] Found in the code: deleting a lead (and merging a duplicate) only sets deleted=1; its card photos, voice notes and notes stay in storage with their files.
- [ ] Deleting one card or voice note empties its file but keeps a small record (needed so other phones learn about the delete).
- [ ] Also check: scan drafts and their source photos after they become leads, cached thumbnails, the Review list.
- [ ] Fix: on delete, remove the files and child records of the lead; keep only a tiny marker (id, deleted, time) for sync; clean old markers after every linked phone has synced; a "Free up space" line in Backup and safety showing storage before and after.

## v0.37 (2026-12-21) - Full lead info, company not a name, team WorkDrive folder
- [x] Lead › Info shows every detail: full name, prefix, first and last name, title, department, company; email, phones, website, LinkedIn; street, city, state, postal code, country; deal; summary; lead ID, added and changed (when and by whom), counts of cards, notes and voice notes.
- [x] A company or brand line (the website or email name, or the same text as the company) is never taken as the person's name unless the person's own mailbox backs it; a name equal to the company is dropped. Bench unchanged (94%, names 96%).
- [x] The team WorkDrive folder link is the starting link on every phone; each phone can change it, clear it (WorkDrive off) or go back with Use the team folder. The folder password is never stored in the app.
- [ ] Send a photo of the card that had its company read as the name, to confirm the fix on it.

## v0.36 (2026-12-21) - Capture never silently does nothing
- [x] Owner report: after a camera capture nothing happened, and Done on the details sheet did nothing. Could not be repeated on the PC (Done closed in 0.1 s, even while reading).
- [x] Done always closes the details sheet (each answer was already saved as it was given); repeated taps are ignored.
- [x] Shutter: if the phone paused or ended the camera feed (after a pop-up, the voice recorder or switching apps), the camera starts again and a message says to tap once more. It also restarts when you come back to the app.
- [x] A photo that cannot be saved now shows a message with the reason, instead of nothing.
- [ ] Check on the owner's phone; if it still happens, the message shown will say why.

## v0.35 (2026-12-21) - Updates arrive by themselves
- [x] Each build publishes version.json. Every time the app opens or comes back on screen (online), it compares that with its own version; when a newer one is live it shows "Updating BCS to v0.xx" and restarts into it. No closing tabs or Check for update needed.
- [x] Tested: an old saved copy switched to the new version on one ordinary refresh, with no restart loop. Works from v0.35 on (a copy older than v0.35 still needs one Check for update or closing its tabs, once).

## v0.34 (2026-12-21) - Profile photo in the usual style
- [x] Welcome: the optional photo sits before the Name box on the same row (owner).
- [x] Profile photo picker (Welcome and Setup › Profile) is round with a camera badge, shows a person shape until there is a photo or a name, then the initials; label Add photo. Lead avatars stay rounded squares.

## v0.33 (2026-12-21) - Welcome fits one screen, install offer comes back
- [x] First-run Welcome (name, email, install) fits one phone screen with no scrolling, even on a small 320 x 568 phone: slim install panel, logo, title and photo on one row, shorter text, keyboard no longer opens by itself.
- [x] Install panel: × hides it only until the page is opened or refreshed again, so the install offer comes back.

## v0.31 (2026-12-21) - Fewer reading misses
- [x] Surname on its own line is joined to the name when the card's own email proves it (surname spelled in the mailbox, or first.initial@); a brand word is never taken as a surname.
- [x] Of two company lines, the one whose word is exactly the email or web domain wins over a logo line with extra letters.
- [x] Bench (29 real cards): 93% to 94%; name 92 to 96%, company 91 to 95%. No card-specific values are used.
- [ ] Left as is: misses where the value is not printed on the card (a title or name the card does not show), and a long company name glued into one word under the logo.

## Performance (P1, owner 2026-12-21)
- [ ] Measure first on a low-end Android phone: app start, camera open, photo to lead, list scrolling, export; then fix the slowest step first.

## v0.30 (2026-12-21) - Blurry and dark photos, install message
- [x] A blurry, dark or unsure photo gets a second read: the photo is cleaned (levels stretched, dark photos brightened, letters sharpened) and read again with a stronger setting; the better reading is kept.
- [x] An email whose @ was lost (e.g. "rajnorthwind.com" next to northwind.com) is put back as raj@northwind.com.
- [x] Bench on 29 real cards: sharp 92% (same, same speed), blurry copies 53 to 57% (company 53 to 60, phones 78 to 89, country 79 to 86), dark copies 83 to 85%. Very blurry emails are still often misread.
- [x] Fixed: after removing BCS from the phone, the browser still said BCS is installed. Now the app forgets that when the browser offers to install again, and the message says how to reinstall.

## v0.28 (2026-12-21) - Backup to Zoho WorkDrive
- [x] Checked first: Zoho refuses every request from the app (the shared link and the official WorkDrive API), so a web app cannot upload there by itself.
- [x] Backup screen > Zoho WorkDrive: save the shared folder link once, pick the folder (current event, Sample, Test or any name) and copy its name with the date (e.g. Test_2026-12-21); 1. Make backup and send (file BCS_<folder>_<time>.zip, WorkDrive app in the share sheet), 2. Open the WorkDrive folder to upload. The folder for each event is made once in WorkDrive.
- [x] Fixed: an empty box left on the Backup screen in v0.27.

## v0.27 (2026-12-21) - Setup rearranged, each place once
- [x] Setup: profile card, then Leads (Review, Duplicates, Card gallery, Reports), Export and share (Export, QR maker), Team and data (Team, Backup and safety), App (Settings, Install), About and help. Tiles and shortcut grid removed; their counts are on the rows.
- [x] Settings: no Profile button, phone name or reset/backup here any more (Profile and Backup own them); What BCS has learned moved under Scanning; version shown only in About.
- [x] Backup no longer repeats Install; Team is just Team, with a Sync file (backup lives in Backup).

## v0.26 (2026-12-21) - Card Scanner merge, part 4: summary picture and card photos
- [x] Summary picture: the main numbers and the top values of each breakdown as one PNG in the app's colours, to share in a chat or mail (Export, and Reports > Share summary as picture).
- [x] Card photos (ZIP): every card photo of the picked leads, with photos.csv saying whose each photo is (Export).

## v0.25 (2026-12-21) - Card Scanner merge, part 3: source type and confidence
- [x] Each scan is marked Card, Event Badge (a role like Delegate or Visitor is printed) or Handwritten (the handwriting reader was needed).
- [x] Reading confidence High / Medium / Low: high when a name or company and a contact way read clearly and agree; a field not on the card does not lower it (Card Scanner rule). On real photos only the blurry card and one other are below high.
- [x] Shown on the lead (tag for badge, handwritten and medium or low confidence; rows under Deal), as Source Type and Confidence columns in Export, and By source type / By confidence in the summary.

## v0.24 (2026-12-21) - Card Scanner merge, part 2: several people on one photo
- [x] A photo with two or more people (two cards side by side, or one card naming two people) becomes one lead per person, cut between their emails; shared company, website and address are filled in, and each lead gets a check "person 1 of 2 on one photo".
- [x] Scan card inside the lead form fills the first person and says how many people the photo has.
- [x] Reading bench: several-people score; real photos split right 29 of 29.

## v0.23 (2026-12-21) - Card Scanner merge, part 1: master files and summary
- [x] Summary (Card Scanner's): leads, complete, need details, scan checks, with card / voice / note / handwritten note / QR, unique contacts (email, then phone, then name+company), same contact twice, unique companies / emails / phones, and by quality, type, event, source, person, country, city.
- [x] Summary sheet in the Excel file and the ZIP; Summary (Excel) on its own; Copy summary as text (Export and Reports).
- [x] Contacts file (.vcf): every named lead as a vCard 3.0, source and event as categories; also contacts.vcf in the ZIP.
- [x] Master columns to pick in Export: Department, Address, Postal Code, Checks, Need Review, Handwritten Note.

## v0.22 (2026-12-21)
- [x] Reports › Team: one row per person from every linked phone (leads, today, top quality %, complete %, cards, voice, notes, last active). Tap a row to filter the whole report; share as a picture; included in the report CSV.
- [x] Sync check: 10 phones paired in a line (data hops up to 9 times) - every lead and card reaches every phone in about 5 s, edits to one lead from both ends merge (tests/team10.test.ts).

## v0.21 (2026-12-21)
- [x] Card reading 83% -> 93% on the 29-card bench: job title 67->91, company 72->91, city 71->90, country 71->93, name 88->92.
- [x] Titles joined by '-' or '&' ("Vice President-IT", "CPO&CO-FOUNDER"); a bracket line after the title joins it.
- [x] Company: logo text with a reading slip matched to the email/web domain; initials matching the domain (SBI); company name split off the front of an address line; glued words split.
- [x] Event badges: the event's website no longer decides the company.
- [x] City: a line naming a known city goes to the address, never the name. Country from the phone code when the card has none (marked for checking).
- [x] Bench keeps the read lines, so rule changes are scored in seconds (bench/offline.test.ts, dev only).

## v0.20 (2026-12-21)
- [x] Delete a lead from the lead page top bar (bin button) and from Edit lead, with an in-app check instead of a browser pop-up.
- [x] Delete a card photo or a voice note (bin button on each); it stays deleted on linked phones and the rest are renumbered.
- [x] Edit lead shows the lead's card photos and voice notes, open, to view, play or delete.
- [x] New lead: tap a card thumbnail to see it full size.
- [x] Card gallery no longer shows cards of deleted leads.
- [x] Setup: all groups always visible; one About and help section (help, demo, version, Check for update).
- [x] Optional profile photo on the Welcome screen; Nova shadow a little stronger; theme hints name Navy too.

## Queued

### Data and settings controls (asked 2026-12-18)
Put them together in Menu › Backup and safety (and Settings where it fits), each with a clear warning and a confirm step:
- [x] **Reset settings:** put Settings back to the defaults; leads, notes and cards stay.
- [x] **Restore:** restore from a backup file (exists today; check it is easy to find and works from the new menu).
- [x] **Clear data:** remove all leads, notes, cards, voice notes and Review drafts from this phone; offer a backup first.
- [x] **Clear backups:** remove saved backup files and the backup folder link, and reset the "last backup" record.
- [x] **Clear everything:** a full reset of this phone, back to the Welcome screen (profile, settings, data, backups).

### Setup and Settings redesign (asked 2026-12-18)
- [x] **Setup tab:** make it more modern, attractive, useful and interactive (not just a plain list).
- [x] **Settings screen:** the current structure does not work for the owner; regroup it into clear sections, each one folding open and shut (expandable), and agree the new grouping with the owner before building.

### Profile (asked 2026-12-18)
- [x] **Delete profile:** a "Delete profile" button in Setup › Profile, with a confirm step. It clears name, email, phone, role and team and goes back to the Welcome screen; leads stay (their Created By / Updated By history is kept). Offer a choice to also clear all data (links to "Clear everything" above).

### Voice recordings (asked 2026-12-18)
- [x] **Play anywhere:** each voice recording plays (play/pause, seek, length) in the lead view and in lead edit.
- [x] **Save the text:** the transcript and a short summary are saved with the lead, under Notes (one note per recording, linked to it).
- [x] **Languages:** transcribe Hindi, Hinglish (Hindi and English mixed) and English; detect the language by itself, show it on the note, and allow a manual pick.

### Home screen (asked 2026-12-18)
- [x] **Install panel on top** (done, also on the Welcome screen): show the "Install BCS" panel at the top of Home, above the stats, until the app is installed or "Not now" is tapped.

### Merge Card Scanner (main) and Image Sorter (optional) into BCS (asked 2026-12-18)
Source files: `../card_scanner_v8_0.html` (main) and `../image_sorter_v1_16_3.html` (optional). Do not change them; study them only when this item starts.
- [x] **Study:** list every Card Scanner feature, and the Image Sorter features worth taking; agree the list before building.
- [x] ~~Zoho Cliq zip to leads~~ Not needed (owner, 2026-12-21): cards are not converted from a Cliq zip. The other Card Scanner features are in BCS (v0.23 to v0.26). Was: **All Card Scanner features in BCS.** Today the flow is: export a Zoho Cliq channel (messages + card photos) → upload the zip to Card Scanner → it reads the cards and builds master files, a summary and a zip, plus many advanced features. In BCS, users share the same details inside the app instead of Cliq, and BCS does all that processing.
- [ ] **Image Sorter features as options:** each one can be turned on or off, both for the whole app (Settings) and by each user.
- [ ] **End result:** review, then put everything into the Zoho CRM **Leads** module:
  - now: offline Excel/CSV made for Zoho CRM's own import;
  - later (plan only): direct import from BCS to Zoho CRM when online.
- [ ] **Online when available, offline always:** use the internet when there is one (for example better reading of cards), and everything still works without it.
- [x] **Team offline, nearby:** 5–10 users with BCS at the same place, no internet. A lead added on one phone shows up on the others. (Linked-phone sync exists today; check it holds for 5–10 phones and covers everything.) Done v0.22: tested with 10 phones in a line.
- [x] **Team reports:** dashboard and summary across all linked phones, such as leads by user, by day and by quality. Done v0.22: team table in Reports.
- [ ] **Accuracy:** card reading must match Claude's card scanner artifact / Claude vision. Download and bundle whatever models are needed so it works offline; measure accuracy on real cards before and after.

### Card Scanner merge: agreed scope (2026-12-18)
- [x] **Not needed:** Cliq ZIP import (leads are typed and cards captured in the app), Accounts matching (check live in Zoho; revisit with direct import).
- [x] **State and country list** from Card Scanner (247 countries, ~3,900 states): country written the standard way, state checked, postcode moved out of State, state/city from the address, country from a known state.
- [x] **Phones:** country code from the country printed on the card (Settings country only when the card has none), same number kept once, every change noted.
- [x] **QR:** says what the QR filled in and where it differs from the printed card.
- [x] **Checks from the scan** shown in Review/edit and on the lead (Card Scanner's "Suggestions").
- [x] **Zoho CSV** in the Card Scanner template order with the fields this app has (Record Id, Lead Name, Created Time, Quality, Type of Association, Event Name, Personal LinkedIn, Note, Additional Phone).
- [x] **Zoho attachments ZIP** (optional): Data/attachmentfile_attachmentfile.csv + Attachments/, Parent ID = Record Id.
- [x] **Lead Source → Status/Quality rules** in Settings › Lead form (empty fields only; "Load Card Scanner table" preset with its 21 sources; applied on save, in the form and in the Zoho file).
- [ ] **Reading quality close to Claude vision, offline.** Claude itself cannot run on a phone. Options to test on real cards: a bigger on-phone vision model in place of Florence-2, the Card Scanner prompt rules on the local reader, several people per photo, card / handwritten / badge type, handwritten note kept apart.
- [ ] **Optional online reading** with an Anthropic API key (needs a paid API account, separate from a Claude plan). Only if the owner gets one.

### Zoho web form push (asked 2026-12-18, plan only)
- [ ] **Push leads to Zoho through a web form** of a custom module, in the background when online, optional. Full plan: `docs/plan-zoho-webform.md`. Do not build until asked.

### Settings and demo (asked 2026-12-18)
- [x] **Settings always open:** no folding; settings moved to the section they belong in and reordered (Organisation, Scanning, Lead form, Voice, AI models, IDs and phone, Notifications, Look, Backup and data), with jump chips and search.
- [x] **Exit demo always visible:** an amber "Demo mode" bar with an Exit demo button on every screen, also during the tour.

### Home quote card and sharing as image (asked 2026-12-18)
- [x] **Moving quote card:** the "thought for today" card on Home slides up to the next quote every few seconds with a gentle up/down movement; swipe or tap to go to the next one, hold to pause.
- [x] **Big quote library, offline:** 1,000–2,000 quotes in categories: Business, Sales, Motivation, Leadership, Professional growth, Work and productivity, Life, Health and wellbeing, Success, Teamwork, Customer service, Learning. Pick categories in Settings › Look and feel; no repeat until all are shown.
  - Sources: public-domain authors (e.g. Franklin, Seneca, Aurelius, Emerson, Lincoln) and short original lines, each with its author; no copyrighted collections. Check attributions (many famous quotes are misattributed); unknown ones say "Unknown".
- [x] **Share as PNG:** a share button on the quote card, each Home number tile, the status bar and every Reports chart/metric. It makes a PNG of that card in the same look (theme, colours, numbers) and opens the phone's share sheet (or downloads on desktop). Offline, drawn on the phone (no upload).

### Neon Grid theme (asked 2026-12-18)
- [x] **Rename** to one word: **Cipher**. Ideas: Cipher, Circuit, Pulse, Synth (owner picks).
- [x] **Running code rain** in the background: falling characters, smooth, light on battery (pauses when the app is hidden, and when the phone asks for less motion).
- [x] **Ambient sounds:** many soft, varied sounds made on the phone (Web Audio, so no files and works offline), a different one each time, medium volume.
- [x] **Sound off by default**, with a Sound on/off switch. These options show and apply only in this theme.
- [x] **Light and Dark match zigram.tech** (Inter font, zigram blues and navy); Cipher only takes the font, its colours stay its own.

### Lead form (asked 2026-12-18)
- [x] **Scan a card from the lead form:** when adding a lead by hand, a "Scan card" button in the form opens the camera. The card is read and fills only the empty fields (typed values stay), and the photo is attached to the lead. Also offer "Scan QR" there.

### Lead form, scanning and Nova (asked 2026-12-18)
- [x] **Dropdowns with Card Scanner values:** Lead quality Hot / Warm / Cool / Dead, Opportunity type Partnership / Direct Client (Partner Client removed), Lead Source from the Card Scanner table. Lists of 2–4 values are tap buttons; longer lists are a dropdown you can type into and search.
- [x] **Lead Source starts as Event** and Event name comes from Setup › Organisation and event (set it from the form too). Quality and Lead Status follow the Lead Source table (now loaded by default).
- [x] **Status and City off the form:** Status follows Lead Source; City is still read from the card and exported. Country and State are dependent searchable dropdowns from the Card Scanner country/state list.
- [x] **One email / phone per box** with + to add Email 2, Phone 2…
- [x] **Shorter form:** Contact, Lead and Address sections, two columns on wider screens, the rest under More details. Title renamed Title / Designation.
- [x] **Auto-save while typing** (kept on the phone, brought back if you leave), Save button still there, Back asks Save or Discard.
- [x] **No Review step for good scans:** a read card becomes a lead in the background with its photos, voice notes, note, quality and type. Only unreadable scans and possible duplicates wait in Review, with the reason. Switch in Setup › Scanning.
- [x] **Photo check after each shot:** preview with Use photo / Retake, warning when blurry, too dark or blown out; the camera shows a warning when a card could not be read.
- [x] **Splash text fixed:** "Business Card Scanner" was cut off by the letter spacing.
- [x] **Buddy:** renamed **Nova**; gets small and waits in its corner while you scroll, type or tap.
- [x] **Slim demo bar** with Exit demo.
- [ ] **Reading as good as Claude vision, offline** stays in the planned list above (Card Scanner merge: agreed scope). It needs a bigger on-phone vision model tested on real cards.

### v0.17 (2026-12-18)
- [x] Quote card: random quotes, no count, category, share button, progress line, leaf or flower; slower, softer slide.
- [x] Nova: small Nova stays in its own spot; no box or border around it, same shadow; bubble says Nova.
- [x] Dark theme is neutral charcoal (was navy); ZIGRAM blue only as the accent.
- [x] Lead source always starts as Event; the event typed once is kept for every next lead.
- [x] Lead Source rules and Status removed everywhere (form, lead view, lead list, reports, Settings, Zoho file).
- [x] Phone boxes show the digit count, green with a tick when the number is complete. Phone hint in plain words.
- [x] Voice notes can be played on the new-lead page before saving.
- [x] Optional profile photo (Profile › tap the badge); shown in the menu; stays on this phone.
- [x] Card reading: reading bench (29 real cards, dev only, photos kept out of git). Score went from 53% to 83% (two-column cards, company from the email domain, junk lines no longer names, city and state from a city list).
- [ ] **Will do later: hybrid reader.** Card text goes to a small offline language model with the Card Scanner prompt rules (Qwen 1.5B class, about 1 GB download), checked by the rules; measure on the bench.
- [ ] **Will do later: "Max" reading** for strong phones: a bigger vision model as an optional download, used when the reading looks unsure.
- [x] ~~Still weak on the bench: job titles (67%), company (72%), city (71%), cards with two people, event badges~~ Done: titles, company, city and badges v0.21; two people v0.24; badge type v0.25.
- [x] ~~Still weak on the bench: blurry or dark photos~~ Better v0.30 (second cleaned read); very blurry emails still weak.
- [x] **Will do later:** profile photo also on the first-run Welcome screen (optional). Done v0.20.

### v0.18 (2026-12-18)
- [x] Four themes: Light, Dark (charcoal), Navy (zigram.tech at night) and Cipher. Splash says Nova.
- [x] Cipher: the falling code shows again (it was hidden behind the page background), a little brighter.

### v0.19 (2026-12-18)
- [x] Quote card: author always shown (the app's own lines are signed Nova), famous quotes come up more, every quote has its own emoji that pops in, quotes slide in from the side, the card follows the finger, faint "tap · swipe" hint.
- [x] Cipher rain: sharp at full pixel density, smooth at the screen's frame rate, bright heads with fading tails, near and far layers, and the style changes every 15 s (katakana, binary, hex, symbols, BCS words).
- [x] Version on the opening (logo) screen, at the bottom. "Check for update" in Setup.

### Setup layout (asked 2026-12-18) - will do later
- [x] One section in Setup for About and Help together. Done v0.20.
- [x] Every Setup section always visible: the last 3 are closed (collapsed) now, so they are easy to miss; show them open, or at least clearly as sections that expand. Done v0.20 (rearranged again in v0.27).
- [x] Nova: make its shadow a little stronger (will do later). Done v0.20.

### On hold (do nothing until asked)
- `../card_scanner_v8_0.html` and `../image_sorter_v1_16_3.html`: keep as they are; read them only when the merge item above starts.
