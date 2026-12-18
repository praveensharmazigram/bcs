// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/** v0.11: save or share one file (moved out of services/export so it loads without the export code). */
import { DEMO } from '../demo/flag';

export function downloadBlob(name: string, blob: Blob) {
  // v0.9: the preview page cannot download files, so it shows what the file holds
  if (DEMO) { void import('../demo/ui').then((u) => u.showFile(name, blob)); return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Use the phone's share sheet when available (good for WhatsApp/email from mobile). */
export async function shareOrDownload(name: string, blob: Blob) {
  if (DEMO) return downloadBlob(name, blob); // v0.9: preview build
  const file = new File([blob], name, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: name }); return; } catch { /* user cancelled -> fall back */ }
  }
  downloadBlob(name, blob);
}
