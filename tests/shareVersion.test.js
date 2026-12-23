import { describe, expect, it } from 'vitest';
import { isShareVersionBound } from '../supabase/functions/_shared/shareVersion.ts';

describe('share version binding', () => {
  const link = { file_id: 'file-1', tenant_id: 'tenant-1' };
  const file = { id: 'file-1', tenant_id: 'tenant-1' };
  const version = { file_id: 'file-1', tenant_id: 'tenant-1' };

  it('accepts a version belonging to the shared file and tenant', () => {
    expect(isShareVersionBound(link, file, version)).toBe(true);
  });

  it('rejects a version belonging to another file', () => {
    expect(isShareVersionBound(link, file, { ...version, file_id: 'file-2' })).toBe(false);
  });

  it('rejects a version or file from another tenant', () => {
    expect(isShareVersionBound(link, { ...file, tenant_id: 'tenant-2' }, version)).toBe(false);
    expect(isShareVersionBound(link, file, { ...version, tenant_id: 'tenant-2' })).toBe(false);
  });
});
