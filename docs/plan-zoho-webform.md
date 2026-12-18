<!-- Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved. -->

# Plan: push leads to Zoho CRM through a Zoho web form (optional, not built)

Status: **plan only**. Build when the owner asks.

## Idea
Zoho CRM can publish a **web form** for a module (Leads, or a custom module made for BCS, e.g. "BCS Leads").
The form's hidden keys are copied into BCS once. When the phone is online, BCS posts each saved lead to that form in the background.
Nobody types the lead a second time, and no Zoho login or API key is needed on the phone.
Excel/CSV export stays the main path; this is an extra switch in Settings.

## Why a custom module
- Leads pushed from phones land in one place, apart from Leads made by hand. A Zoho workflow, or a person, can review them and convert them to real Leads.
- Its fields can be made to match BCS 1:1: Record Id (BCS lead ID), Quality, Type of Association, Event Name, Note, Checks, Created By and so on.
- Duplicate check on **Record Id** in the form settings means a lead sent twice is not created twice.

## One-time setup in Zoho (by the owner)
1. Setup › Modules › create the custom module "BCS Leads" with the fields listed under "Field map" below.
2. Setup › Channels › Web forms › that module › new form. Add every field and turn **CAPTCHA off**: an app cannot, and must not, solve a captcha.
   Set the landing page (return URL) to the BCS link, e.g. `https://praveensharmazigram.github.io/bcs/zoho-ok.html`.
3. Save, open "Embed code" and copy the HTML.

## One-time setup in BCS (Settings › Zoho)
- Paste the embed HTML. BCS reads it and stores, on the phone only:
  - the form `action` URL (it depends on the Zoho data centre: crm.zoho.com / .in / .eu …);
  - the hidden keys (`xnQsjsdp`, `xmIwtLD`, `actionType`, `returnURL`);
  - the list of field input names and their labels.
- A mapping screen: each Zoho form field gets a BCS field from a dropdown, auto-picked by label (same labels as the Zoho CSV export).
- These values come from Settings, never from code. Nothing is committed to the public repo, and the keys travel to linked phones only with team sync.
- A **"Send a test lead"** button.

## How sending works
1. **Queue:** saving a lead (or tapping "Send to Zoho") adds it to a `zohoPush` table: lead id, status `waiting | sent | confirmed | failed`, tries, last error, time.
2. **When:** only when online, from the existing background loop. Also when the app opens and when the network comes back. One lead at a time with a short gap, so the form limit is not hit.
3. **Post:** a browser page cannot read the reply from another site (CORS), so two ways:
   - **A (preferred):** fill a hidden `<form>` and submit it into a hidden `<iframe>`. Zoho then sends the iframe to the return URL, a tiny BCS page `zoho-ok.html` on the same site. That page tells the app "done" with `postMessage`, so the send is **confirmed**.
   - **B (fallback):** `fetch(action, { method: 'POST', mode: 'no-cors', body: FormData })`. It cannot see the reply, so the lead is only marked **sent (not confirmed)**.
4. **Retry:** a failed or unconfirmed send is tried again later (1 min, 5 min, 30 min, then daily), up to a set number of tries. The Record Id duplicate check in Zoho makes a repeat harmless.
5. **Edits:** a web form can only create. An edited lead is re-sent only if the Zoho form updates on duplicate (check whether the edition allows it), otherwise it is marked "changed after sending".
6. **Card photos:** web forms take a small number of file-upload fields with a size cap. Send the front card image, made smaller on the phone. The full photos still go by the Zoho attachments ZIP.

## Field map (BCS → web form)
Record Id → leadId · First Name · Last Name (required: fall back to full name, then company) · Company · Title · Email · Secondary Email · Mobile · Phone ·
Website · Lead Source · Lead Status · Quality · Type of Association · Event Name · Personal LinkedIn · Street · City · State · Zip Code · Country ·
Note (all notes and voice transcripts) · Description (summary, checks) · Created Time · Created By (user name and email from the Profile) · Card image (file field).

## Screens
- Settings › Zoho: paste the form, the field map, an on/off switch, "Send a test lead", the data centre shown.
- Lead page: a small "Zoho: sent ✓ / waiting / failed (retry)" badge.
- Setup: a tile "Waiting to send to Zoho: n".
- Reports: sent / waiting / failed counts by user.

## Limits and risks (check before building)
- **Daily submission limits** for web forms depend on the Zoho edition. Check the owner's edition and show a warning when near the limit.
- **CAPTCHA** must be off for this form. If Zoho forces it on, this plan cannot work: fall back to the CSV export or, later, the Zoho API (OAuth).
- **No real answer with fallback B:** only the iframe return page (A) gives a confirmation. Test A on Android Chrome and iPhone Safari (third-party iframe rules).
- **Spam:** anyone who reads the form keys could post to the form. Keep the module separate, with a Zoho approval rule (web form "approval" setting) or a review step.
- **Privacy:** leads leave the phone only when this switch is on. Say so in Settings and Help.
- **Offline first holds:** nothing waits on the network; the queue just sends later.

## Build steps (when asked)
1. `services/zohoForm.ts`: parse the embed HTML (action, hidden inputs, field names) and build the FormData from a lead with the map. Unit tests with a saved sample of embed code.
2. `zohoPush` table in Dexie (schema version bump) + queue runner (online check, backoff, one at a time).
3. `public/zoho-ok.html` (return page that calls `postMessage` to the opener/parent) + the hidden iframe sender with a timeout.
4. Settings › Zoho screen with paste, map, test, on/off.
5. Lead badge, Setup tile, Reports counts.
6. Test on a Zoho trial org: create, repeat (duplicate check), offline then online, 50 leads in a row (limits), Android and iPhone.
