// CampusDrive — Mandatory Public Health Check Edge Function
// Route: GET /functions/v1/health
// Never exposes secrets, keys, connection strings, or internal stack traces.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'GET') {
    return jsonResponse({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET for /health.' } }, 405);
  }

  let dbStatus: 'reachable' | 'degraded' = 'degraded';

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');

    if (supabaseUrl && supabaseAnonKey) {
      const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false },
      });
      const { error } = await supabase.rpc('list_public_tenants');
      if (!error) {
        dbStatus = 'reachable';
      }
    }
  } catch {
    dbStatus = 'degraded';
  }

  const healthy = dbStatus === 'reachable';
  return jsonResponse(
    {
      status: healthy ? 'healthy' : 'degraded',
      service: 'CampusDrive',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      backend: {
        api: 'operational',
        database: dbStatus,
      },
    },
    healthy ? 200 : 503,
  );
});
