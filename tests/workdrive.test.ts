// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// v0.28: WorkDrive backup names and links (made-up values)
import { describe, it, expect } from 'vitest';
import { cleanWorkdriveLink, workdriveFolder, workdriveFile } from '../src/services/workdrive';

describe('WorkDrive backup', () => {
  it('accepts WorkDrive links from any Zoho region and nothing else', () => {
    expect(cleanWorkdriveLink(' https://workdrive.zohoexternal.in/external/abc123 ')).toBe('https://workdrive.zohoexternal.in/external/abc123');
    expect(cleanWorkdriveLink('https://workdrive.zoho.com/folder/xyz')).toBe('https://workdrive.zoho.com/folder/xyz');
    expect(cleanWorkdriveLink('http://workdrive.zohoexternal.in/external/abc')).toBe('');
    expect(cleanWorkdriveLink('https://workdrive.zohoexternal.in.evil.test/x')).toBe('');
    expect(cleanWorkdriveLink('not a link')).toBe('');
  });
  it('names the folder after the event and date, and the file with the time', () => {
    const d = new Date(2026, 11, 21, 9, 5);
    expect(workdriveFolder('Fintech Fest 2026', d)).toBe('FintechFest2026_2026-12-21');
    expect(workdriveFolder('sample', d)).toBe('Sample_2026-12-21');
    expect(workdriveFolder('  ', d)).toBe('Backup_2026-12-21');
    expect(workdriveFile('Test', '.zip', d)).toBe('BCS_Test_2026-12-21_0905.zip');
  });
});
