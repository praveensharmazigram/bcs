// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
export type Side = 'F' | 'B' | 'O';
// v0.4: export type FieldSource = 'ocr' | 'vlm' | 'qr' | 'voice' | 'note' | 'manual' | 'suggestion';
export type FieldSource = 'ocr' | 'vlm' | 'qr' | 'voice' | 'note' | 'manual' | 'suggestion' | 'ai';

export interface BaseRec {
  id: string;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
  updatedBy: string;
  deleted?: 0 | 1;
}

export interface EmailVal { value: string; primary?: boolean }
export interface PhoneVal { e164: string; display: string; type: 'mobile' | 'work' | 'fax' | 'other'; ext?: string; primary?: boolean }
export interface Address { line1?: string; line2?: string; city?: string; state?: string; postalCode?: string; country?: string }

export type SourceType = 'card' | 'badge' | 'handwritten'; // v0.25
export type ScanConfidence = 'high' | 'medium' | 'low'; // v0.25

export interface Lead extends BaseRec {
  leadId: string;
  prefix?: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  title?: string;
  department?: string;
  company?: string;
  emails: EmailVal[];
  phones: PhoneVal[];
  websites: string[];
  address?: Address;
  linkedin?: string;
  leadQuality?: string;
  opportunityType?: string;
  status?: string;
  source?: string;
  eventName?: string;
  tags: string[];
  customFields: Record<string, unknown>;
  summary?: string;
  fieldSources: Record<string, { from: FieldSource; confidence?: number }>;
  missingFields: string[];
  duplicateOf?: string;
  /** v0.13: details skipped in the quick step after the scan; shown as reminders until they are added */
  followSkip?: string[];
  /** v0.15: what the scan changed or doubted (country code added, postcode moved out of State, QR differs...), Card Scanner style */
  checks?: string[];
  /** v0.25: what was scanned: printed card, event badge or handwritten paper (Card Scanner's Source Type) */
  sourceType?: SourceType;
  /** v0.25: how sure the reading is (Card Scanner's Confidence) */
  scanConfidence?: ScanConfidence;
  /** v0.6: when each field was last changed (field name, or customFields.<key>), for merging edits from other phones */
  clocks?: Record<string, number>;
  // search / duplicate keys (computed on save)
  emailKeys: string[];
  phoneKeys: string[];
  domainKey?: string;
  nameKey?: string;
  companyKey?: string;
}

export interface Card extends BaseRec {
  leadId: string;
  cardCode: string;
  side: Side;
  seq: number;
  fileName: string;
  blob: Blob;
  thumb?: Blob;
  ocrText?: string;
  scanEngine?: string;
  dHash?: string;
}

export interface Note extends BaseRec {
  leadId: string;
  text: string;
  kind: 'typed' | 'handwritten' | 'voice-transcript';
}

export interface VoiceNote extends BaseRec {
  leadId: string;
  seq: number;
  fileName: string;
  blob: Blob;
  durationSec?: number;
  transcript?: string;
  summary?: string;
  // v0.3: status: 'saved' | 'transcribing' | 'done' | 'failed';
  status: 'saved' | 'queued' | 'transcribing' | 'done' | 'failed';
  /** v0.4: language the speech model detected or was told to use */
  language?: string;
  /** v0.15: language picked for this recording ('auto' | 'en' | 'hi' | 'hinglish' | 'translate'); else the Settings one */
  langWanted?: string;
  /** v0.4: the Note (kind 'voice-transcript') that mirrors this transcript, so exports include it */
  noteId?: string;
  error?: string;
}

export type CustomFieldType = 'text' | 'number' | 'date' | 'picklist' | 'multiselect' | 'checkbox' | 'phone' | 'email' | 'url';
export interface CustomFieldDef {
  key: string;
  label: string;
  type: CustomFieldType;
  options?: string[];
  required?: boolean;
  showInList?: boolean;
  exportOrder?: number;
  autoDetectHints?: string[];
  /** v0.15: when the field was last added and last removed, so removals reach linked phones (see sync/lists.ts) */
  addedAt?: number;
  deletedAt?: number;
}

// v0.14: export interface Picklist { key: string; values: string[] }
/** v0.15: added / removed: when each value was last added or removed, so removals reach linked phones */
export interface Picklist { key: string; values: string[]; added?: Record<string, number>; removed?: Record<string, number> }

export interface DuplicateLog {
  id: string;
  leadIdA: string;
  leadIdB: string;
  matchType: 'exact' | 'strong' | 'weak' | 'image';
  score: number;
  action: 'blocked' | 'merged' | 'linked' | 'kept-both' | 'dismissed';
  by: string;
  at: number;
}

export interface Settings {
  id: 'settings';
  orgName: string;
  leadIdPrefix: string;
  defaultCountry: string; // ISO-3166 alpha-2
  deviceCode: string;
  deviceName: string;
  userName: string;
  /** v0.11 Profile: optional details about the person using this phone (kept on this phone only) */
  userEmail?: string;
  userPhone?: string;
  userRole?: string;
  userTeam?: string;
  /** v0.17: optional profile photo, a small square JPEG (data URL, about 256 px); stays on this phone */
  userPhoto?: string;
  currentEvent: string;
  autoSummary: boolean;
  autoTranscribe: boolean;
  modelProfile: 'lite' | 'standard' | 'max';
  /** v0.4: voice notes: 'auto' (detect), a language code such as 'en' or 'hi', or 'translate' (any language to English text) */
  voiceLanguage?: string;
  /** v0.5: fill empty fields from notes and voice transcripts automatically (default on) */
  autoFillFromNotes?: boolean;
  /** v0.5: read cards with the smart scan model: 'off', 'auto' (only when the card reader is unsure) or 'always' */
  smartScan?: 'off' | 'auto' | 'always';
  /** v0.13: open the quick step (note, voice, quality, type) right after each scan; on unless turned off */
  askAfterScan?: boolean;
  /** v0.15: a read card becomes a lead by itself (no Review step); unset = on */
  autoSaveScans?: boolean;
  duplicateMode: 'block' | 'warn' | 'auto-merge';
  requiredFields: string[];
  fileNamePattern: string;
  exportColumns: string[];
  /** v0.15: Lead Source decides Quality and Lead Status when they are left empty (Card Scanner rule table) */
  sourceRules?: SourceRule[];
  seqDate: string; // YYMMDD of last issued lead number
  seq: number;
}

/** v0.15: one row of the Lead Source table */
export interface SourceRule { source: string; quality: string; status: string }

export interface Counter { key: string; value: number }

/** A capture waiting to become a lead (scan results to review). Also acts as the background job queue. */
export interface DraftCard { blob: Blob; thumb?: Blob; side: Side; ocrText?: string; dHash?: string; sameAsLeadId?: string }
export interface Draft {
  id: string;
  createdAt: number;
  updatedAt: number;
  kind: 'card' | 'front-back' | 'batch-source' | 'handwritten' | 'qr' | 'voice' | 'manual';
  status: 'queued' | 'processing' | 'ready' | 'failed';
  progress?: string;
  error?: string;
  /** original photo(s) for queued work */
  sources: { blob: Blob; side: Side }[];
  /** card images after crop */
  cards: DraftCard[];
  voice?: { blob: Blob; durationSec: number }[];
  fields?: Partial<Lead>;
  unused?: string[];
  engine?: string;
  parentId?: string;
  /** v0.13: answers given in the quick step right after the scan; saved as they are typed or tapped */
  followUp?: FollowUp;
  /** v0.13: a voice note still being recorded, saved every second so a closed or killed app keeps it */
  voicePartial?: { blob: Blob; durationSec: number };
  /** v0.15: why this scan waits in Review instead of becoming a lead by itself (unreadable, duplicate…) */
  hold?: string;
}
/** v0.13: the quick step after a scan. skipped lists what was left out, so the lead can remind about it. */
export interface FollowUp { note?: string; quality?: string; type?: string; skipped?: FollowItem[]; doneAt?: number }
export type FollowItem = 'note' | 'voice' | 'quality' | 'type';
