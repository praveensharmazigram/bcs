// Real round trip with the same libraries the app uses: make a QR / barcode image, then read it back with ZXing (WASM).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import QRCode from 'qrcode';
import bwipjs from 'bwip-js/node';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { leadToVCard, parseCodePayload } from '../src/parse/codeParser';

beforeAll(async () => {
  const wasm = readFileSync(resolve('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'));
  await prepareZXingModule({ overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer }, fireImmediately: true });
});

describe('QR and barcode round trip', () => {
  it('reads back a lead vCard QR code', async () => {
    const vcard = leadToVCard({ leadId: 'LD-261217-K7QX-0007', firstName: 'Meera', lastName: 'Iyer', fullName: 'Meera Iyer', company: 'Nimbus Analytics', title: 'VP Marketing',
      emails: [{ value: 'meera@nimbus.io' }], phones: [{ e164: '+919900112233', display: '', type: 'mobile' }], websites: ['https://nimbus.io'] });
    const png = await QRCode.toBuffer(vcard, { margin: 2, scale: 6 });
    const [r] = await readBarcodes(new Uint8Array(png), { formats: ['QRCode'] });
    expect(r.text).toBe(vcard);
    const p = parseCodePayload(r.text, r.format, 'IN');
    expect(p.fields).toMatchObject({ firstName: 'Meera', lastName: 'Iyer', company: 'Nimbus Analytics', title: 'VP Marketing' });
  });

  it('reads back a Code 128 lead ID barcode', async () => {
    const png = await bwipjs.toBuffer({ bcid: 'code128', text: 'LD-261217-K7QX-0007', scale: 3, includetext: true, paddingwidth: 10, paddingheight: 10, backgroundcolor: 'FFFFFF' });
    const res = await readBarcodes(new Uint8Array(png), { formats: ['Code128'] });
    expect(res[0]?.text).toBe('LD-261217-K7QX-0007');
  });
});
