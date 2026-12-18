// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * QR code and barcode reading (offline) and generation.
 * Reading: the browser's own BarcodeDetector when it exists (fast, Android Chrome), otherwise ZXing compiled to
 * WebAssembly, bundled with the app (no CDN). Generating: qrcode for QR, bwip-js for other barcode types.
 */
import zxingWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

export interface FoundCode { text: string; format: string; box?: { x: number; y: number; w: number; h: number } }

type NativeDetector = { detect: (src: ImageBitmapSource) => Promise<{ rawValue: string; format: string; boundingBox: DOMRectReadOnly }[]> };
let native: NativeDetector | null | undefined;

async function nativeDetector(): Promise<NativeDetector | null> {
  if (native !== undefined) return native;
  native = null;
  const BD = (globalThis as unknown as { BarcodeDetector?: { new (o?: { formats: string[] }): NativeDetector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  if (BD) {
    try {
      const formats = await BD.getSupportedFormats();
      if (formats.includes('qr_code')) native = new BD({ formats });
    } catch { /* fall back to ZXing */ }
  }
  return native;
}

let zx: Promise<typeof import('zxing-wasm/reader')> | null = null;
function zxing() {
  if (!zx) {
    zx = import('zxing-wasm/reader').then((m) => {
      m.prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? zxingWasmUrl : prefix + path) } });
      return m;
    });
  }
  return zx;
}

const FMT: Record<string, string> = { qr_code: 'QRCode', ean_13: 'EAN-13', ean_8: 'EAN-8', upc_a: 'UPC-A', upc_e: 'UPC-E', code_128: 'Code128', code_39: 'Code39', code_93: 'Code93', itf: 'ITF', codabar: 'Codabar', data_matrix: 'DataMatrix', pdf417: 'PDF417', aztec: 'Aztec' };

/** Read every code in a photo or a camera frame. */
export async function readCodes(src: Blob | ImageData): Promise<FoundCode[]> {
  const nd = await nativeDetector();
  if (nd) {
    try {
      const img = src instanceof Blob ? await createImageBitmap(src) : src;
      const r = await nd.detect(img);
      if (img instanceof ImageBitmap) img.close();
      if (r.length) return r.map((c) => ({ text: c.rawValue, format: FMT[c.format] ?? c.format, box: { x: c.boundingBox.x, y: c.boundingBox.y, w: c.boundingBox.width, h: c.boundingBox.height } }));
      if (!(src instanceof Blob)) return []; // live frames: do not double the work every tick
    } catch { /* fall through */ }
  }
  const m = await zxing();
  const res = await m.readBarcodes(src, { tryHarder: true, maxNumberOfSymbols: 8, formats: [] });
  return res.filter((r) => r.isValid && r.text).map((r) => {
    const p = r.position; const xs = [p.topLeft.x, p.topRight.x, p.bottomLeft.x, p.bottomRight.x], ys = [p.topLeft.y, p.topRight.y, p.bottomLeft.y, p.bottomRight.y];
    return { text: r.text, format: r.format, box: { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) } };
  });
}

export type GenType = 'qrcode' | 'code128' | 'ean13' | 'upca' | 'code39' | 'datamatrix' | 'pdf417';
export const GEN_TYPES: { key: GenType; label: string; hint: string }[] = [
  { key: 'qrcode', label: 'QR code', hint: 'Any text, link or contact card' },
  { key: 'code128', label: 'Code 128', hint: 'Letters and numbers, for labels (for example a lead ID)' },
  { key: 'ean13', label: 'EAN-13', hint: '12 or 13 digits, product barcode' },
  { key: 'upca', label: 'UPC-A', hint: '11 or 12 digits, product barcode' },
  { key: 'code39', label: 'Code 39', hint: 'Upper-case letters, digits and - . $ / + %' },
  { key: 'datamatrix', label: 'Data Matrix', hint: 'Small square code' },
  { key: 'pdf417', label: 'PDF417', hint: 'Wide 2D code (badges, IDs)' }
];

/** Draw a code into a canvas and return it as a PNG blob. Throws with a readable message when the text does not fit the type. */
export async function generateCode(type: GenType, text: string, scale = 4): Promise<Blob> {
  const canvas = document.createElement('canvas');
  if (type === 'qrcode') {
    const QR = await import('qrcode');
    await QR.toCanvas(canvas, text, { errorCorrectionLevel: text.length > 300 ? 'L' : 'M', margin: 2, scale: Math.max(4, scale + 2) });
  } else {
    const bwip = (await import('bwip-js/browser')).default;
    bwip.toCanvas(canvas, { bcid: type, text, scale, includetext: !['datamatrix', 'pdf417'].includes(type), textxalign: 'center', paddingwidth: 10, paddingheight: 10, backgroundcolor: 'FFFFFF' });
  }
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not draw the code'))), 'image/png'));
}
