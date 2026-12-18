// Copies the ONNX Runtime Web files the OCR worker needs into public/ort/ so the app never depends on a CDN.
// The OCR library bundles ONNX Runtime 1.24.3, so package.json pins onnxruntime-web to that exact version.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const src = resolve('node_modules/onnxruntime-web/dist');
const dst = resolve('public/ort');
const files = ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'];
mkdirSync(dst, { recursive: true });
for (const f of files) {
  if (!existsSync(resolve(src, f))) { console.error('Missing ' + f + ' — run npm install first.'); process.exit(1); }
  copyFileSync(resolve(src, f), resolve(dst, f));
  console.log('copied ' + f);
}

// v0.4: Transformers.js (voice transcription) ships its own ONNX Runtime build; copy its files to public/ort-tf/.
const tfSrc = ['node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist', 'node_modules/onnxruntime-web/dist']
  .map((p) => resolve(p)).find((p) => existsSync(resolve(p, 'ort-wasm-simd-threaded.asyncify.wasm')));
const tfDst = resolve('public/ort-tf');
mkdirSync(tfDst, { recursive: true });
for (const f of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  if (!tfSrc || !existsSync(resolve(tfSrc, f))) { console.error('Missing ' + f + ' for voice transcription — run npm install first.'); process.exit(1); }
  copyFileSync(resolve(tfSrc, f), resolve(tfDst, f));
  console.log('copied ort-tf/' + f);
}
