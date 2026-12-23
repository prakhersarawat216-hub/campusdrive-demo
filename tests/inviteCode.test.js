import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration008 = readFileSync(
  new URL('../supabase/migrations/008_invite_codes.sql', import.meta.url),
  'utf8',
);

describe('tenant invite-code migration', () => {
  it('creates an admin-only membership invite mechanism', () => {
    expect(migration008).toContain('CREATE TABLE IF NOT EXISTS public.tenant_invite_codes');
    expect(migration008).toContain('public.is_tenant_admin(p_tenant_id)');
  });

  it('validates invite role, expiry and use limits', () => {
    expect(migration008).toContain("p_role NOT IN ('member', 'tenant_admin')");
    expect(migration008).toContain('p_expiry_hours < 1');
    expect(migration008).toContain('p_max_uses < 1');
  });

  it('rejects revoked, expired and exhausted invite codes', () => {
    expect(migration008).toContain('v_row.revoked_at IS NOT NULL');
    expect(migration008).toContain('v_row.expires_at <= now()');
    expect(migration008).toContain('v_row.use_count >= v_row.max_uses');
  });
});
