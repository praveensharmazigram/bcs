// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.28: backup to a Zoho WorkDrive folder through its public upload link. Zoho lets only its own pages use
 * that link (a web app is refused), so BCS names the file and the folder, shares the file (the WorkDrive app
 * takes it on Android) and opens the folder link for upload. Nothing here goes online by itself.
 */

/** a WorkDrive share link (any Zoho data centre: .com, .in, .eu ...), or '' when it is not one */
export function cleanWorkdriveLink(raw: string): string {
  const t = raw.trim();
  try {
    const u = new URL(t);
    // only Zoho's own region endings, so a look-alike such as workdrive.zoho.com.example.test is refused
    return u.protocol === 'https:' && /(^|\.)workdrive\.zoho(external)?\.(com|in|eu|com\.au|jp|ca|sa|uk|com\.cn)$/.test(u.hostname) ? u.href : '';
  } catch { return ''; }
}

/** letters and digits only, words run together ("Fintech Fest 2026" -> "FintechFest2026") */
const tidy = (s: string) => s.normalize('NFKD').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('').slice(0, 40);

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** the folder for this backup: the event (or Sample, Test, any word) and the date, e.g. "FintechFest_2026-12-21" */
export function workdriveFolder(tag: string, d = new Date()): string {
  return `${tidy(tag) || 'Backup'}_${day(d)}`;
}

/** the backup file inside it, with the time so several backups a day do not clash */
export function workdriveFile(tag: string, ext: string, d = new Date()): string {
  const hm = `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  return `BCS_${workdriveFolder(tag, d)}_${hm}${ext}`;
}
