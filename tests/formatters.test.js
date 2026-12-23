import { describe, expect, it } from 'vitest';
import { formatBytes, getFileExtension, getShareLinkStatus } from '../src/utils/formatters.js';

describe('formatters', () => {
  it('formats byte values cleanly across units', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1.00 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.00 MB');
    expect(formatBytes(25 * 1024 * 1024)).toBe('25 MB');
  });

  it('extracts uppercase file extensions safely', () => {
    expect(getFileExtension('cloud-notes.pdf')).toBe('PDF');
    expect(getFileExtension('README')).toBe('FILE');
  });

  it('derives share link status badges accurately', () => {
    const future = new Date(Date.now() + 3600 * 1000).toISOString();
    const past = new Date(Date.now() - 3600 * 1000).toISOString();

    expect(getShareLinkStatus({ expires_at: future, revoked_at: null, access_count: 0, max_accesses: null }).label).toBe('Active');
    expect(getShareLinkStatus({ expires_at: past, revoked_at: null, access_count: 0, max_accesses: null }).label).toBe('Expired');
    expect(getShareLinkStatus({ expires_at: future, revoked_at: past, access_count: 0, max_accesses: null }).label).toBe('Revoked');
  });
});
