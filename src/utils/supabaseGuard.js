/**
 * Safety helpers validating browser-side Supabase environment variables.
 * Prevents accidentally shipping a privileged `service_role` key in Vite!
 */

export function isValidSupabaseUrl(url = '') {
  const trimmed = String(url).trim();
  if (!trimmed || trimmed.includes('YOUR_PROJECT_REF')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function detectServiceRoleKey(key = '') {
  const trimmed = String(key).trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('sb_secret_')) return true;

  const parts = trimmed.split('.');
  if (parts.length !== 3) return false;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const json = atob(padded);
    const payload = JSON.parse(json);
    return payload?.role === 'service_role';
  } catch {
    return false;
  }
}

export function isPlaceholderKey(key = '') {
  const trimmed = String(key).trim();
  return !trimmed || trimmed.includes('YOUR_SUPABASE_ANON_PUBLIC_KEY');
}
