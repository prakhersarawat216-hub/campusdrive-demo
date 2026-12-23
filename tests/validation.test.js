import { describe, expect, it } from 'vitest';
import {
  calculateQuotaMetrics,
  isShareLinkUsable,
  isStrongEnoughPassword,
  isValidEmail,
  sanitizeFileName,
  validateFileUpload,
} from '../src/utils/validation.js';

describe('sanitizeFileName', () => {
  it('strips dangerous path and filesystem characters', () => {
    expect(sanitizeFileName('../../secret:file*name?.pdf')).toBe('.._.._secret_file_name_.pdf');
  });

  it('falls back to untitled_file when empty', () => {
    expect(sanitizeFileName('   ')).toBe('untitled_file');
  });
});

describe('validateFileUpload', () => {
  const baseLimits = {
    quotaBytes: 50 * 1024 * 1024,
    usedBytes: 40 * 1024 * 1024,
    maxFileSizeBytes: 10 * 1024 * 1024,
    allowedMimeTypes: ['application/pdf', 'image/png'],
  };

  it('accepts a valid PDF within remaining quota and max file size', () => {
    const res = validateFileUpload({
      ...baseLimits,
      file: { size: 5 * 1024 * 1024, type: 'application/pdf' },
    });
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it('rejects empty 0-byte files', () => {
    const res = validateFileUpload({
      ...baseLimits,
      file: { size: 0, type: 'application/pdf' },
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('0-byte'))).toBe(true);
  });

  it('rejects disallowed MIME types', () => {
    const res = validateFileUpload({
      ...baseLimits,
      file: { size: 1024, type: 'application/x-msdownload' },
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('not permitted'))).toBe(true);
  });

  it('rejects files exceeding max single file size limit', () => {
    const res = validateFileUpload({
      ...baseLimits,
      usedBytes: 0,
      file: { size: 12 * 1024 * 1024, type: 'application/pdf' },
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('maximum allowed file size'))).toBe(true);
  });

  it('rejects uploads exceeding remaining storage quota', () => {
    const res = validateFileUpload({
      ...baseLimits,
      usedBytes: 48 * 1024 * 1024,
      file: { size: 3 * 1024 * 1024, type: 'application/pdf' },
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('insufficient remaining storage quota'))).toBe(true);
  });
});

describe('calculateQuotaMetrics', () => {
  it('computes healthy, warning, and critical thresholds accurately', () => {
    expect(calculateQuotaMetrics(20, 100)).toMatchObject({ remainingBytes: 80, usagePercent: 20, status: 'healthy' });
    expect(calculateQuotaMetrics(80, 100)).toMatchObject({ remainingBytes: 20, usagePercent: 80, status: 'warning' });
    expect(calculateQuotaMetrics(95, 100)).toMatchObject({ remainingBytes: 5, usagePercent: 95, status: 'critical' });
  });

  it('never reports negative remaining bytes when over quota', () => {
    const res = calculateQuotaMetrics(120, 100);
    expect(res.remainingBytes).toBe(0);
    expect(res.usagePercent).toBe(100);
  });
});

describe('auth & share link validators', () => {
  it('validates email format and password minimum length', () => {
    expect(isValidEmail('prakher@abes.ac.in')).toBe(true);
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isStrongEnoughPassword('short')).toBe(false);
    expect(isStrongEnoughPassword('StrongPass123')).toBe(true);
  });

  it('checks share link active, expired, revoked, and access limit states', () => {
    const now = Date.parse('2026-12-23T10:00:00Z');
    expect(isShareLinkUsable({ expires_at: '2026-12-24T10:00:00Z', revoked_at: null, access_count: 0, max_accesses: 5 }, now))
      .toEqual({ usable: true, reason: 'ACTIVE' });
    expect(isShareLinkUsable({ expires_at: '2026-12-22T10:00:00Z', revoked_at: null, access_count: 0, max_accesses: null }, now))
      .toEqual({ usable: false, reason: 'EXPIRED' });
    expect(isShareLinkUsable({ expires_at: '2026-12-24T10:00:00Z', revoked_at: '2026-12-23T09:00:00Z', access_count: 0, max_accesses: null }, now))
      .toEqual({ usable: false, reason: 'REVOKED' });
    expect(isShareLinkUsable({ expires_at: '2026-12-24T10:00:00Z', revoked_at: null, access_count: 3, max_accesses: 3 }, now))
      .toEqual({ usable: false, reason: 'LIMIT_REACHED' });
  });
});
