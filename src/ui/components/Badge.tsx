// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
export function QualityBadge({ v }: { v?: string }) {
  if (!v) return null;
  return <span className={'badge q-' + v.toLowerCase().replace(/\s+/g, '-')}>{v}</span>;
}
export function SourceBadge({ from }: { from?: string }) {
  if (!from || from === 'manual') return null;
  // v0.4: const label: Record<string, string> = { ocr: 'Scan', vlm: 'AI', qr: 'QR', voice: 'Voice', note: 'Note', suggestion: 'Suggested' };
  const label: Record<string, string> = { ocr: 'Scan', vlm: 'Smart scan', qr: 'QR', voice: 'Voice', note: 'Note', suggestion: 'Suggested', ai: 'AI' };
  return <span className="badge src">{label[from] ?? from}</span>;
}
