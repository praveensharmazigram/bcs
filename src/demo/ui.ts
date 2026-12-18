// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.9 preview: the page that hosts the preview blocks pop-up dialogs, downloads, the camera, the microphone and
 * phone-to-phone links. These helpers show a short notice instead, and show exported files inside the page.
 */
const css = `
.demo-bar{background:#0f766e;color:#fff;font:13px/1.4 system-ui,sans-serif;padding:8px 40px 8px 12px;position:relative}
.demo-bar b{font-weight:600}.demo-bar button{position:absolute;right:6px;top:4px;background:none;border:0;color:#fff;font-size:18px;width:32px;height:32px}
.demo-toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);background:#111827;color:#fff;padding:10px 14px;border-radius:10px;font:14px/1.4 system-ui,sans-serif;z-index:9999;max-width:90vw;box-shadow:0 6px 20px #0004}
.demo-modal{position:fixed;inset:0;background:#0008;z-index:9998;display:flex;align-items:flex-end;justify-content:center}
.demo-sheet{background:#fff;color:#111;width:100%;max-width:720px;max-height:85vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px;font:14px/1.45 system-ui,sans-serif}
.demo-sheet h3{margin:0 0 4px;font-size:16px;word-break:break-all}.demo-sheet .m{color:#555;font-size:13px;margin:0 0 10px}
.demo-sheet pre{background:#f3f4f6;padding:10px;border-radius:8px;overflow:auto;font-size:12px;white-space:pre}
.demo-sheet table{border-collapse:collapse;font-size:12px;display:block;overflow:auto}.demo-sheet td,.demo-sheet th{border:1px solid #ddd;padding:4px 6px;white-space:nowrap;text-align:left}
.demo-sheet img{max-width:100%;border-radius:8px}.demo-sheet .row{display:flex;gap:8px;margin-top:12px}
.demo-sheet button{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #ccc;background:#fff;font-size:15px}.demo-sheet button.p{background:#111827;color:#fff;border-color:#111827}
@media(prefers-color-scheme:dark){.demo-sheet{background:#1f2937;color:#f3f4f6}.demo-sheet .m{color:#9ca3af}.demo-sheet pre{background:#111827}.demo-sheet button{background:#374151;color:#fff;border-color:#4b5563}.demo-sheet td,.demo-sheet th{border-color:#4b5563}}
/* v0.10: the preview's own bits follow the app's hacker theme (rules above are the v0.9 look) */
.demo-bar{background:var(--card);color:var(--text);border-bottom:1px solid var(--line-2);font-family:var(--mono);font-size:12px;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.demo-bar b{color:var(--accent)}.demo-bar button{color:var(--muted)}
.demo-toast{background:var(--sheet);color:var(--text);border:1px solid var(--line-2);box-shadow:var(--glow);font-family:var(--mono);font-size:13px}
.demo-sheet,.demo-sheet button{background:var(--sheet);color:var(--text);border-color:var(--line-2)}
.demo-sheet .m{color:var(--muted)}.demo-sheet pre{background:var(--field);border:1px solid var(--line);font-family:var(--mono)}
.demo-sheet td,.demo-sheet th{border-color:var(--line-2)}.demo-sheet h3{font-family:var(--mono);color:var(--accent)}
.demo-sheet button.p{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
`;

export function installDemoUi() {
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  const bar = document.createElement('div');
  bar.className = 'demo-bar';
  bar.innerHTML = '<b>Preview with sample data.</b> Camera, microphone, downloads and phone pairing are simulated here. Reloading the page resets it.<button aria-label="Hide">×</button>';
  bar.querySelector('button')!.onclick = () => bar.remove();
  document.body.insertBefore(bar, document.body.firstChild);
  // pop-up dialogs are blocked in the preview: confirmations go ahead, messages show as a notice
  window.alert = (m?: unknown) => toast(String(m ?? ''));
  window.confirm = (m?: string) => { toast('Done. (The preview skips this question: ' + (m ?? '') + ')'); return true; };
  window.prompt = () => null;
}

let tt: number | undefined;
export function toast(msg: string, ms = 3500) {
  document.querySelectorAll('.demo-toast').forEach((e) => e.remove());
  const d = document.createElement('div');
  d.className = 'demo-toast';
  d.textContent = msg;
  document.body.appendChild(d);
  window.clearTimeout(tt);
  tt = window.setTimeout(() => d.remove(), ms);
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Show an exported file inside the page, since the preview cannot download or share. */
export async function showFile(name: string, blob: Blob) {
  const kb = blob.size < 1024 * 1024 ? (blob.size / 1024).toFixed(1) + ' KB' : (blob.size / 1048576).toFixed(1) + ' MB';
  const wrap = document.createElement('div');
  wrap.className = 'demo-modal';
  const sheet = document.createElement('div');
  sheet.className = 'demo-sheet';
  wrap.appendChild(sheet);
  wrap.onclick = (e) => { if (e.target === wrap) wrap.remove(); };
  sheet.innerHTML = `<h3>${esc(name)}</h3><p class="m">${kb} · In the installed app this file is saved or shared. Here is what it holds:</p><div class="body">Reading…</div><div class="row"></div>`;
  const body = sheet.querySelector('.body') as HTMLElement;
  const row = sheet.querySelector('.row') as HTMLElement;
  const close = document.createElement('button');
  close.className = 'p'; close.textContent = 'Close'; close.onclick = () => wrap.remove();
  document.body.appendChild(wrap);
  try {
    const lower = name.toLowerCase();
    if (/\.(csv|txt|json|vcf|md)$/.test(lower)) {
      const text = (await blob.text()).replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/);
      body.innerHTML = `<pre>${esc(lines.slice(0, 40).join('\n'))}${lines.length > 40 ? '\n…' : ''}</pre>`;
      const copy = document.createElement('button');
      copy.textContent = 'Copy text';
      copy.onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copy is blocked here'); } };
      row.appendChild(copy);
    } else if (/\.(png|jpe?g|webp)$/.test(lower) || blob.type.startsWith('image/')) {
      body.innerHTML = `<img alt="" src="${URL.createObjectURL(blob)}">`;
    } else if (lower.endsWith('.zip')) {
      const JSZip = (await import('jszip')).default;
      const z = await JSZip.loadAsync(blob);
      const files = Object.values(z.files).filter((f) => !f.dir);
      body.innerHTML = `<p>${files.length} files:</p><pre>${esc(files.map((f) => f.name).join('\n'))}</pre>`;
    } else if (lower.endsWith('.xlsx')) {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await blob.arrayBuffer());
      body.innerHTML = wb.worksheets.map((ws) => {
        const rows: string[] = [];
        ws.eachRow((r, i) => { if (i <= 8) rows.push('<tr>' + (r.values as unknown[]).slice(1).map((v) => `<${i === 1 ? 'th' : 'td'}>${esc(typeof v === 'object' && v ? ((v as { text?: string }).text ?? JSON.stringify(v)) : v)}</${i === 1 ? 'th' : 'td'}>`).join('') + '</tr>'); });
        return `<p><b>Sheet: ${esc(ws.name)}</b> · ${ws.rowCount} rows</p><table>${rows.join('')}</table>`;
      }).join('');
    } else body.textContent = 'File type: ' + (blob.type || 'unknown');
  } catch (e) {
    body.textContent = 'Could not show this file: ' + String((e as Error)?.message ?? e);
  }
  row.appendChild(close);
}

/**
 * v0.9 fix: if anything fails while the preview starts, show the reason on the page instead of a blank screen,
 * so a phone without developer tools still tells us what went wrong.
 */
export function showStartError(msg: string) {
  let box = document.getElementById('demo-err');
  if (!box) {
    box = document.createElement('div');
    box.id = 'demo-err';
    box.style.cssText = 'margin:12px;padding:12px;border-radius:10px;background:#fee2e2;color:#7f1d1d;font:13px/1.45 system-ui,sans-serif;white-space:pre-wrap;word-break:break-word';
    const root = document.getElementById('root');
    (root?.parentNode ?? document.body).insertBefore(box, root ?? null);
  }
  box.textContent = (box.textContent ? box.textContent + '\n' : 'The preview hit a problem:\n') + msg.slice(0, 600);
}

export function catchStartErrors() {
  addEventListener('error', (e) => showStartError(String((e as ErrorEvent).message || (e as ErrorEvent).error || 'Unknown error')));
  addEventListener('unhandledrejection', (e) => {
    const r = (e as PromiseRejectionEvent).reason;
    showStartError(String(r?.stack ?? r?.message ?? r));
  });
}
