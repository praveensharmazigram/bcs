// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/** One recognised text line with its axis-aligned box (pixels in the source image). */
export interface OcrLine { text: string; x: number; y: number; w: number; h: number; score: number }

export type FieldKey = 'fullName' | 'title' | 'company' | 'emails' | 'phones' | 'websites' | 'linkedin' | 'address' | 'city' | 'state' | 'postalCode' | 'country' | 'department';

export interface ParsedPhone { raw: string; label?: 'mobile' | 'work' | 'fax' | 'other' }

export interface ParsedCard {
  fullName?: string;
  title?: string;
  department?: string;
  company?: string;
  emails: string[];
  phones: ParsedPhone[];
  websites: string[];
  linkedin?: string;
  addressLine?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  /** 0..1 per field */
  confidence: Partial<Record<FieldKey, number>>;
  /** lines not used for any field; offered as suggestions */
  unused: string[];
  rawText: string;
  /** v0.25: the card names the wearer's role (Delegate, Visitor ...): an event badge */
  badge?: boolean;
}

/** Convert a 4-point polygon to an axis-aligned box. */
export function polyToLine(text: string, poly: [number, number][], score: number): OcrLine {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { text, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, score };
}
