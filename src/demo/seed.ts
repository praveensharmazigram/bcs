// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.9 preview: fills the in-memory database with made-up leads, cards, notes, voice notes, custom fields and a
 * duplicate pair, then queues a few sample scans so the background reading can be watched in Review.
 */
import { db } from '../db/schema';
import type { Lead, VoiceNote, CustomFieldDef } from '../db/types';
import { ensureSetup, saveSettings, actor, getSettings } from '../services/settings';
import { saveLead, emptyLead, addNote, addCard } from '../db/repos/leads';
import { normalizePhone, splitName } from '../services/normalize';
import { thumbnail, dHashBlob } from '../utils/image';
import { voiceFileName } from '../services/leadId';
import { saveTranscript } from '../services/transcribeQueue';
import { enqueueScan, addCodeDraft } from '../services/scanQueue';
import { uid } from '../utils/id';
import { hub } from '../sync/hub';
import { cardPhoto, batchPhoto, sampleWav, SAMPLE_VCARD } from './samples';
import { expectLines } from './fake';

const FIELDS: CustomFieldDef[] = [
  { key: 'budget', label: 'Budget', type: 'text', autoDetectHints: ['budget', 'lakh', 'crore'], showInList: true },
  { key: 'decision_timeline', label: 'Decision timeline', type: 'picklist', options: ['This month', 'This quarter', 'Next quarter', 'Next year'], autoDetectHints: ['decision', 'timeline'] },
  { key: 'products', label: 'Products of interest', type: 'multiselect', options: ['CRM', 'Analytics', 'Helpdesk', 'Billing'], autoDetectHints: ['crm', 'analytics', 'helpdesk', 'billing'] },
  { key: 'demo_booked', label: 'Demo booked', type: 'checkbox' }
];

interface Seed {
  name: string; title?: string; company?: string; email?: string; phones?: string[]; web?: string; city?: string; country?: string;
  quality?: string; type?: string; status?: string; source?: string; custom?: Record<string, unknown>; summary?: string;
  card?: string; back?: boolean; notes?: string[]; handwritten?: string; voice?: string; from?: 'ocr' | 'qr' | 'manual';
}

const SEEDS: Seed[] = [
  { name: 'Rohit Mehra', title: 'Vice President, Sales', company: 'Brightline Systems', email: 'rohit.mehra@brightlinesystems.in', phones: ['+91 98111 22334'], web: 'brightlinesystems.in', city: 'New Delhi', country: 'IN', quality: 'Hot', type: 'New Business', status: 'Contacted', source: 'Event', custom: { budget: '25 lakh', decision_timeline: 'This quarter', products: ['CRM', 'Analytics'], demo_booked: true }, card: 'rohit', from: 'ocr',
    summary: 'CRM rollout for about 40 users this quarter, budget near 25 lakh. Proposal due Friday; demo with their IT head to be booked.',
    notes: ['Asked for references from two retail customers.'], voice: 'Met Rohit at the Brightline stall. They want a CRM rollout for 40 users this quarter, budget around 25 lakh. Hot lead, send the proposal by Friday and book a demo with their IT head.' },
  { name: 'R. Mehra', company: 'Brightline Systems Pvt Ltd', email: 'rohit.mehra@brightlinesystems.in', phones: ['+91 11 4155 6677'], city: 'New Delhi', country: 'IN', quality: 'Warm', source: 'Website', from: 'manual', notes: ['Filled the contact form on the website (second entry for the same person).'] },
  { name: 'Ananya Iyer', title: 'Head of Procurement', company: 'Northwind Logistics Pvt Ltd', email: 'ananya.iyer@northwindlogistics.in', phones: ['+91 98450 12345'], web: 'northwindlogistics.in', city: 'Bengaluru', country: 'IN', quality: 'Warm', type: 'Partnership', status: 'New', source: 'Event', card: 'ananya', from: 'ocr',
    notes: ['Looking for a vendor portal for 120 suppliers. Wants a call after their board meeting.'] },
  { name: 'Priya Sharma', title: 'Operations Manager', company: 'Sunrise Hospitality', email: 'priya.sharma@sunrisehospitality.in', phones: ['+91 98765 43210'], web: 'sunrisehospitality.in', city: 'Jaipur', country: 'IN', quality: 'Hot', type: 'Upsell', status: 'Qualified', source: 'Meeting', custom: { products: ['Analytics', 'Helpdesk'], decision_timeline: 'This month' }, card: 'priya', from: 'ocr',
    summary: 'Existing analytics customer; wants the hospitality bundle. Decision this month, follow-up on Tuesday.',
    voice: 'Priya ka feedback accha tha. They already use our analytics and want to upsell to the hospitality bundle with helpdesk. Decision this month, follow up next Tuesday.' },
  { name: 'Vikram Singh', title: 'Director IT', company: 'Apex Manufacturing', email: 'vikram.singh@apexmfg.in', phones: ['+91 99887 66554', '+91 20 2765 4321'], web: 'apexmfg.in', city: 'Pune', country: 'IN', quality: 'Cold', type: 'Renewal', status: 'Proposal', source: 'Referral', custom: { budget: '8 lakh', decision_timeline: 'Next quarter' }, from: 'manual',
    notes: ['Contract ends in March. Price is the main concern; compare with their current vendor.'] },
  { name: 'Fatima Khan', title: 'Partner', company: 'Khan & Associates', email: 'fatima@khanassociates.in', city: 'Mumbai', country: 'IN', quality: 'Warm', type: 'Vendor', status: 'New', source: 'Event', from: 'manual',
    notes: ['Phone number not given yet. Offers legal review for contracts.'] },
  { name: 'Karan Malhotra', title: 'Founder & CEO', company: 'Pixelcraft Studios', email: 'karan@pixelcraftstudios.in', phones: ['+91 99100 55432', '+91 124 456 7890'], web: 'pixelcraftstudios.in', city: 'Gurugram', country: 'IN', quality: 'Hot', type: 'New Business', status: 'Won', source: 'Event', custom: { products: ['Billing'], demo_booked: true, budget: '4 lakh' }, card: 'karan', back: true, from: 'ocr',
    summary: 'Signed for billing. Front and back of the card saved.' },
  { name: 'Lisa Wong', title: 'Senior Buyer', company: 'Harbor Retail Group', email: 'lisa.wong@harborretail.sg', phones: ['+65 6123 4567'], web: 'harborretail.sg', city: 'Singapore', country: 'SG', quality: 'Warm', type: 'Partnership', status: 'Contacted', source: 'Event', card: 'lisa', from: 'ocr',
    notes: ['Expanding to India next year; wants a distributor contact.'] },
  { name: 'Suresh Patel', company: 'Patel Traders', phones: ['+91 94260 33221'], city: 'Ahmedabad', country: 'IN', quality: 'Cold', status: 'New', source: 'Walk-in', from: 'manual',
    handwritten: 'Suresh Patel, Patel Traders. 94260 33221. Wholesale, wants a price list. Call after Diwali.' }
];

// v0.10: export async function seedDemo() {
/** v0.11: `scans: false` (demo mode in the real app) leaves out the waiting scans, which need the card reader. */
export async function seedDemo(opts: { scans?: boolean } = {}) {
  await ensureSetup();
  await saveSettings({
    orgName: 'Sample Org', leadIdPrefix: 'BCS', deviceCode: 'DEMO', deviceName: 'Preview phone', userName: 'You',
    currentEvent: 'Tech Expo 2026', defaultCountry: 'IN', requiredFields: [], autoTranscribe: true, autoSummary: true
  });
  await db.fieldDefs.bulkPut(FIELDS);
  const s = await getSettings();
  const now = Date.now();

  for (const [i, x] of SEEDS.entries()) {
    const l: Lead = {
      ...emptyLead(), ...splitName(x.name), fullName: x.name, title: x.title, company: x.company,
      emails: x.email ? [{ value: x.email, primary: true }] : [],
      phones: (x.phones ?? []).map((p) => normalizePhone(p, x.country ?? 'IN')).filter((p): p is NonNullable<typeof p> => !!p),
      websites: x.web ? [x.web] : [], address: { city: x.city, country: x.country },
      leadQuality: x.quality, opportunityType: x.type, status: x.status, source: x.source, eventName: x.source === 'Event' ? 'Tech Expo 2026' : undefined,
      customFields: x.custom ?? {}, summary: x.summary,
      fieldSources: x.from ? Object.fromEntries(['fullName', 'title', 'company', 'emails', 'phones', 'websites'].map((k) => [k, { from: x.from! }])) : {}
    };
    let r = await saveLead(l);
    if (r.status === 'duplicate') r = await saveLead(l, { force: true }); // keeps both and logs the pair
    if (r.status !== 'saved') continue;
    const id = r.lead.leadId;
    if (x.card) {
      for (const side of x.back ? (['F', 'B'] as const) : (['F'] as const)) {
        const p = await cardPhoto(x.card, side);
        await addCard(id, p.blob, side, { thumb: await thumbnail(p.blob), dHash: await dHashBlob(p.blob).catch(() => undefined), scanEngine: 'paddleocr-ppocrv5-mobile', ocrText: p.lines.map((q) => q.text).join('\n') });
      }
    }
    for (const n of x.notes ?? []) await addNote(id, n);
    if (x.handwritten) await addNote(id, x.handwritten, 'handwritten');
    if (x.voice) {
      const blob = sampleWav(4);
      const v: VoiceNote = { id: uid(), leadId: id, seq: 1, blob, durationSec: 4, status: 'done', fileName: voiceFileName(id, 1, 'wav'), createdAt: now, updatedAt: now, createdBy: actor(s), updatedBy: actor(s) };
      await db.voice.put(v);
      await saveTranscript(v.id, x.voice, 'en');
    }
    // keep the hand-written summary where one is given (the transcript above may have written its own)
    if (x.summary) await db.leads.update(r.lead.id, { summary: x.summary });
    if (i === 0) fakeTeammate(id);
  }

  // a voice note that the preview transcribes in the background, as the real app does with auto-transcribe on
  const ana = await db.leads.where('leadId').equals((await db.leads.filter((l) => l.fullName === 'Ananya Iyer').first())?.leadId ?? '').first();
  if (ana) {
    const blob = sampleWav(3);
    await db.voice.put({ id: uid(), leadId: ana.leadId, seq: 1, blob, durationSec: 3, status: 'saved', fileName: voiceFileName(ana.leadId, 1, 'wav'), createdAt: now, updatedAt: now, createdBy: actor(s), updatedBy: actor(s) });
  }

  if (opts.scans === false) return;
  // scans waiting to be read: one card, a photo with three cards (one is already a lead), and a contact QR code
  const one = await cardPhoto('james');
  expectLines(one.lines);
  await enqueueScan('card', [{ blob: one.blob, side: 'F' }]);
  const many = await batchPhoto(['sneha', 'arjun', 'ananya']);
  expectLines(many.lines);
  await enqueueScan('batch-source', [{ blob: many.blob, side: 'O' }]);
  await addCodeDraft({ text: SAMPLE_VCARD, format: 'QRCode' });
}

/** A made-up teammate who has the first lead open, to show the "who else is here" banner. */
function fakeTeammate(leadId: string) {
  const beat = () => {
    hub.presence.set('demo-teammate', { origin: 'demo-teammate', name: 'Ravi (sample teammate)', leadId, seq: Date.now(), sid: 'demo', at: Date.now() });
    (hub as unknown as { emit: () => void }).emit();
  };
  beat();
  window.setInterval(beat, 20000);
}
