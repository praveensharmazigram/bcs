# BCS: task queue

Requests waiting to be built, in the order they came in. Move an item to the README "What's new" list once it ships.

## Queued

### Data and settings controls (asked 2026-12-18)
Put them together in Menu › Backup and safety (and Settings where it fits), each with a clear warning and a confirm step:
- [ ] **Reset settings:** put Settings back to the defaults; leads, notes and cards stay.
- [ ] **Restore:** restore from a backup file (exists today; check it is easy to find and works from the new menu).
- [ ] **Clear data:** remove all leads, notes, cards, voice notes and Review drafts from this phone; offer a backup first.
- [ ] **Clear backups:** remove saved backup files and the backup folder link, and reset the "last backup" record.
- [ ] **Clear everything:** a full reset of this phone, back to the Welcome screen (profile, settings, data, backups).

### Setup and Settings redesign (asked 2026-12-18)
- [ ] **Setup tab:** make it more modern, attractive, useful and interactive (not just a plain list).
- [ ] **Settings screen:** the current structure does not work for the owner; regroup it into clear sections, each one folding open and shut (expandable), and agree the new grouping with the owner before building.

### Profile (asked 2026-12-18)
- [ ] **Delete profile:** a "Delete profile" button in Setup › Profile, with a confirm step. It clears name, email, phone, role and team and goes back to the Welcome screen; leads stay (their Created By / Updated By history is kept). Offer a choice to also clear all data (links to "Clear everything" above).

### Voice recordings (asked 2026-12-18)
- [ ] **Play anywhere:** each voice recording plays (play/pause, seek, length) in the lead view and in lead edit.
- [ ] **Save the text:** the transcript and a short summary are saved with the lead, under Notes (one note per recording, linked to it).
- [ ] **Languages:** transcribe Hindi, Hinglish (Hindi and English mixed) and English; detect the language by itself, show it on the note, and allow a manual pick.

### Home screen (asked 2026-12-18)
- [x] **Install panel on top** (done, also on the Welcome screen): show the "Install BCS" panel at the top of Home, above the stats, until the app is installed or "Not now" is tapped.

### Merge Card Scanner (main) and Image Sorter (optional) into BCS (asked 2026-12-18)
Source files: `../card_scanner_v8_0.html` (main) and `../image_sorter_v1_16_3.html` (optional). Do not change them; study them only when this item starts.
- [ ] **Study:** list every Card Scanner feature, and the Image Sorter features worth taking; agree the list before building.
- [ ] **All Card Scanner features in BCS.** Today the flow is: export a Zoho Cliq channel (messages + card photos) → upload the zip to Card Scanner → it reads the cards and builds master files, a summary and a zip, plus many advanced features. In BCS, users share the same details inside the app instead of Cliq, and BCS does all that processing.
- [ ] **Image Sorter features as options:** each one can be turned on or off, both for the whole app (Settings) and by each user.
- [ ] **End result:** review, then put everything into the Zoho CRM **Leads** module:
  - now: offline Excel/CSV made for Zoho CRM's own import;
  - later (plan only): direct import from BCS to Zoho CRM when online.
- [ ] **Online when available, offline always:** use the internet when there is one (for example better reading of cards), and everything still works without it.
- [ ] **Team offline, nearby:** 5–10 users with BCS at the same place, no internet. A lead added on one phone shows up on the others. (Linked-phone sync exists today; check it holds for 5–10 phones and covers everything.)
- [ ] **Team reports:** dashboard and summary across all linked phones, such as leads by user, by day and by quality.
- [ ] **Accuracy:** card reading must match Claude's card scanner artifact / Claude vision. Download and bundle whatever models are needed so it works offline; measure accuracy on real cards before and after.

### On hold (do nothing until asked)
- `../card_scanner_v8_0.html` and `../image_sorter_v1_16_3.html`: keep as they are; read them only when the merge item above starts.
