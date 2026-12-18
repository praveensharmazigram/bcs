// Optional: download the card-reader models into public/models/ so your own deployment serves them
// (then phones download them from your site instead of the model publisher). Run: npm run fetch-models
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE = 'https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/';
const files = ['PP-OCRv5_mobile_det_onnx_infer.tar', 'PP-OCRv5_mobile_rec_onnx_infer.tar'];
const dst = resolve('public/models');
mkdirSync(dst, { recursive: true });
for (const f of files) {
  const out = resolve(dst, f);
  if (existsSync(out)) { console.log('already have ' + f); continue; }
  console.log('downloading ' + f + ' ...');
  const r = await fetch(BASE + f);
  if (!r.ok) { console.error('Failed: ' + r.status + ' ' + f); process.exit(1); }
  writeFileSync(out, Buffer.from(await r.arrayBuffer()));
  console.log('saved ' + f);
}
