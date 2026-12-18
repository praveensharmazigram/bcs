// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/** v0.9 fix preview: stands in for the on-device card reader, which the preview never loads. */
export class PaddleOCR {
  static async create(): Promise<never> { throw new Error('The card reader is not part of the preview.'); }
}
