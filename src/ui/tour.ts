// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.11: the guided demo tour. Each step opens a screen, points at one part of it and Bit explains it
 * (in a bubble, and out loud when his voice is on). Works on the sample data of the preview and of demo mode.
 */
import { useSyncExternalStore } from 'react';

export interface TourStep { route: string | (() => Promise<string>); target?: string; title: string; text: string }

async function firstLead(tab = ''): Promise<string> {
  const { db } = await import('../db/schema');
  const l = (await db.leads.where('deleted').equals(0).sortBy('createdAt'))[0];
  return l ? 'lead/' + encodeURIComponent(l.leadId) + (tab ? '/' + tab : '') : 'leads';
}

export const TOUR: TourStep[] = [
  { route: '', target: '.stats', title: 'Home', text: 'Welcome to the BCS demo. This is Home: today\'s numbers, what needs you, quick actions and recent activity. Everything here is sample data.' },
  { route: '', target: '.scan-btn', title: 'Scan', text: 'Every lead starts at the big Scan button: a card photo, front and back, a batch of cards, a QR code, a gallery photo, a voice note or typing.' },
  { route: 'review', target: '.screen h1', title: 'Review', text: 'Scans are read on the phone, with no internet, and wait here. Check the details, fix anything, then save them as leads.' },
  { route: 'leads', target: '.chiprow', title: 'Leads', text: 'Your leads. Search, or tap a chip to filter by quality, missing details or today. Swipe a lead left to call, email or add a note. Hold one to select several.' },
  { route: () => firstLead(), target: '.hero-card', title: 'A lead', text: 'A lead\'s page. The top card has quick actions and its quality, type and status. The tabs hold details, notes, voice notes, card photos and a QR code.' },
  // v0.14: { route: () => firstLead('history'), target: '.segtabs', title: 'History', text: 'History shows who added and changed what, and when. Your name comes from your profile in the Menu.' },
  { route: () => firstLead('history'), target: '.segtabs', title: 'History', text: 'History shows who added and changed what, and when. Your name comes from your profile in Setup.' },
  { route: 'duplicates', target: '.screen h1', title: 'Duplicates', text: 'Leads that look the same are flagged here. Merge them into one, or keep both.' },
  { route: 'export', target: '.screen h1', title: 'Export', text: 'Export to CSV, Excel, or a ZIP with every card photo and voice note, named after its lead and ready for your CRM.' },
  { route: 'team', target: '.screen h1', title: 'Team', text: 'Phones at the same event pair with a QR code over Wi-Fi or a hotspot, then keep sharing leads with each other, all offline.' },
  { route: 'profile', target: '.screen h1', title: 'Profile', text: 'Your profile. Your name goes on every lead, note and card you add or change, so the team knows who did what.' },
  // v0.14: { route: 'more', target: '.mgroup', title: 'Done', text: 'That is the tour. Tap me any time for tips and quotes, or open the Help guide from the Menu. Have a great event!' }
  { route: 'more', target: '.mgroup', title: 'Done', text: 'That is the tour. Tap me any time for tips and quotes, or open the Help guide from Setup. Have a great event!' }
];

let step = -1;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function startTour() { step = 0; emit(); }
export function endTour() { step = -1; emit(); }
export function moveTour(d: number) { step = Math.max(0, Math.min(TOUR.length - 1, step + d)); emit(); }
export function useTourStep(): number {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => step, () => step);
}
