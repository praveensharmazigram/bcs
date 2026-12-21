// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { cachedFileUrl, isPackReady } from './models';
import { polyToLine, type OcrLine } from '../parse/types';
import { DEMO } from '../demo/flag';

type Ocr = { predict: (img: Blob | ImageBitmap, params?: Record<string, unknown>) => Promise<{ image: { width: number; height: number }; items: { poly: [number, number][]; text: string; score: number }[]; metrics: { totalMs: number } }[]> };
let instance: Promise<Ocr> | null = null;

export const OCR_ENGINE = 'paddleocr-ppocrv5-mobile';

/** Lazily start the OCR engine in a Web Worker (keeps the UI smooth). */
export function getOcr(): Promise<Ocr> {
  if (!instance) {
    instance = (async () => {
      if (!(await isPackReady('ocr'))) throw new Error('OCR_NOT_DOWNLOADED');
      const { PaddleOCR } = await import('@paddleocr/paddleocr-js');
      const det = await cachedFileUrl('ocr', 'det');
      const rec = await cachedFileUrl('ocr', 'rec');
      const threads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
      return (await PaddleOCR.create({
        textDetectionModelName: 'PP-OCRv5_mobile_det',
        textDetectionModelAsset: { url: det },
        textRecognitionModelName: 'PP-OCRv5_mobile_rec',
        textRecognitionModelAsset: { url: rec },
        worker: true,
        ortOptions: { backend: 'wasm', wasmPaths: new URL('./ort/', document.baseURI).href, numThreads: threads }
      } as never)) as unknown as Ocr;
    })();
    instance.catch(() => { instance = null; });
  }
  return instance;
}

// v0.29: export async function ocrImage(blob: Blob): Promise<{ lines: OcrLine[]; width: number; height: number; ms: number }> {
// v0.30: hard = look harder, for a blurry or dark photo: find text at full size and accept fainter text and lines
export async function ocrImage(blob: Blob, hard = false): Promise<{ lines: OcrLine[]; width: number; height: number; ms: number }> {
  // v0.9: the preview build has no card reader; it returns the text of the sample card instead
  if (DEMO) return (await import('../demo/fake')).demoOcr(blob);
  const ocr = await getOcr();
  // v0.29: const [r] = await ocr.predict(blob, { textDetLimitSideLen: 1280, textRecScoreThresh: 0.5 });
  const [r] = await ocr.predict(blob, hard
    ? { textDetLimitSideLen: 1920, textDetThresh: 0.2, textDetBoxThresh: 0.45, textDetUnclipRatio: 1.8, textRecScoreThresh: 0.35 }
    : { textDetLimitSideLen: 1280, textRecScoreThresh: 0.5 });
  return { lines: r.items.map((i) => polyToLine(i.text, i.poly, i.score)), width: r.image.width, height: r.image.height, ms: r.metrics.totalMs };
}
