// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// File-name safe slug: ASCII-fold, spaces -> '-', strip reserved characters, cap length.
export function slugify(input: string | undefined | null, max = 40): string {
  const s = (input ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\\/:*?"<>|#%&{}$!'@+`=]/g, ' ')
    .replace(/[^A-Za-z0-9 ._-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  const cut = s.slice(0, max).replace(/[-.]+$/g, '');
  return cut || 'NA';
}
