import { createClient } from '@supabase/supabase-js';
import { detectServiceRoleKey, isPlaceholderKey, isValidSupabaseUrl } from '../utils/supabaseGuard.js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const hasAccidentalServiceRoleKey = detectServiceRoleKey(supabaseAnonKey);

export const isSupabaseConfigured = Boolean(
  !hasAccidentalServiceRoleKey &&
    isValidSupabaseUrl(supabaseUrl) &&
    !isPlaceholderKey(supabaseAnonKey),
);

export const functionsBaseUrl = (
  import.meta.env.VITE_FUNCTIONS_BASE_URL ||
  (supabaseUrl ? `${supabaseUrl.replace(/\/+$/, '')}/functions/v1` : '')
).replace(/\/+$/, '');

// Real Supabase client — ONLY active when valid public client credentials are set.
// NEVER accepts a service_role key or falls back to localStorage mocks!
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Performs a real network + schema check against Supabase PostgreSQL.
 * Never returns fake success.
 */
export async function verifySupabaseConnection() {
  if (hasAccidentalServiceRoleKey) {
    return {
      connected: false,
      reason: 'SERVICE_ROLE_BLOCKED',
      message: 'A privileged service_role/secret key was detected in VITE_SUPABASE_ANON_KEY. Replace it with the public anon/publishable key immediately.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      connected: false,
      reason: 'NOT_CONFIGURED',
      message: 'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are not configured in .env yet.',
    };
  }

  try {
    const { data, error } = await supabase.rpc('list_public_tenants');
    if (error) {
      return {
        connected: false,
        reason: 'SCHEMA_OR_AUTH_ERROR',
        message: `Supabase reachable, but schema check failed: ${error.message}. Run migrations 001–003 and seed.sql.`,
      };
    }
    return {
      connected: true,
      reason: 'OK',
      tenantCount: Array.isArray(data) ? data.length : 0,
      message: `Connected to Supabase (${Array.isArray(data) ? data.length : 0} active tenant workspace(s)).`,
    };
  } catch (err) {
    return {
      connected: false,
      reason: 'NETWORK_ERROR',
      message: `Could not reach Supabase: ${err.message || 'Network error'}`,
    };
  }
}
