import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration002 = readFileSync(
  new URL('../supabase/migrations/002_rls_and_storage.sql', import.meta.url),
  'utf8',
);
const migration007 = readFileSync(
  new URL('../supabase/migrations/007_access_control_hardening.sql', import.meta.url),
  'utf8',
);
const migration006 = readFileSync(
  new URL('../supabase/migrations/006_share_version_binding.sql', import.meta.url),
  'utf8',
);

describe('cross-tenant security policy regressions', () => {
  it('keeps file reads and mutations tenant-member scoped', () => {
    expect(migration002).toContain('CREATE POLICY "files_select_tenant_member"');
    expect(migration002).toContain('public.is_tenant_member(tenant_id)');
    expect(migration002).toContain('CREATE POLICY "files_update_owner_or_admin"');
  });

  it('keeps private Storage reads and inserts tenant-member scoped', () => {
    expect(migration002).toContain('"campusdrive_storage_read_tenant"');
    expect(migration002).toContain('"campusdrive_storage_insert_tenant"');
    expect(migration002).toContain('public.is_tenant_member(((storage.foldername(name))[1])::uuid)');
  });

  it('restricts direct Storage deletion instead of allowing all tenant members', () => {
    expect(migration007).toContain('"campusdrive_storage_delete_owner_or_admin"');
    expect(migration007).not.toMatch(/CREATE POLICY "campusdrive_storage_delete_tenant"[\s\S]*?public\.is_tenant_member/m);
  });

  it('keeps initial tenant assignment serialized and rejects missing profiles', () => {
    expect(migration007).toContain('FROM public.profiles');
    expect(migration007).toContain('FOR UPDATE');
    expect(migration007).toContain('User profile not found');
  });

  it('binds share versions to the same file and tenant', () => {
    expect(migration006).toContain('v.file_id = NEW.file_id');
    expect(migration006).toContain('v.tenant_id = NEW.tenant_id');
    expect(migration006).toContain('Share-link version must belong to the same file and tenant');
  });

  it('contains no broad tenant-member direct Storage delete policy after migration 007', () => {
    expect(migration007).toContain('DROP POLICY IF EXISTS "campusdrive_storage_delete_tenant"');
    expect(migration007).not.toContain('CREATE POLICY "campusdrive_storage_delete_tenant"');
  });
});
