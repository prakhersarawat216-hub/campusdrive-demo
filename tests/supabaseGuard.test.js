import { describe, expect, it } from 'vitest';
import { detectServiceRoleKey, isPlaceholderKey, isValidSupabaseUrl } from '../src/utils/supabaseGuard.js';

function makeFakeJwt(payload) {
  const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.sig`;
}

describe('Supabase frontend credential guards', () => {
  it('validates HTTPS/localhost URLs and rejects placeholders', () => {
    expect(isValidSupabaseUrl('https://abcdefghij.supabase.co')).toBe(true);
    expect(isValidSupabaseUrl('https://YOUR_PROJECT_REF.supabase.co')).toBe(false);
    expect(isValidSupabaseUrl('http://evil.example.com')).toBe(false);
    expect(isValidSupabaseUrl('not-a-url')).toBe(false);
  });

  it('detects accidental service_role JWTs and sb_secret_ keys', () => {
    expect(detectServiceRoleKey(makeFakeJwt({ role: 'service_role' }))).toBe(true);
    expect(detectServiceRoleKey('sb_secret_123456')).toBe(true);
    expect(detectServiceRoleKey(makeFakeJwt({ role: 'anon' }))).toBe(false);
    expect(detectServiceRoleKey('sb_publishable_123456')).toBe(false);
  });

  it('recognizes placeholder anon keys', () => {
    expect(isPlaceholderKey('')).toBe(true);
    expect(isPlaceholderKey('YOUR_SUPABASE_ANON_PUBLIC_KEY')).toBe(true);
    expect(isPlaceholderKey('sb_publishable_real_key')).toBe(false);
  });
});
