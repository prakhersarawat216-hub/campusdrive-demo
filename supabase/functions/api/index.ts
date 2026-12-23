// =====================================================================
// CampusDrive — Stateless REST API Edge Function
// Routes (relative to /functions/v1/api):
//   GET    /health
//   GET    /tenants
//   GET    /storage/usage?tenant_id=...
//   GET    /files?tenant_id=...&category=...&search=...
//   POST   /files
//   GET    /files/:id
//   PATCH  /files/:id
//   DELETE /files/:id
//   GET    /files/:id/versions
//   POST   /files/:id/versions
//   POST   /files/:id/versions/:versionId/restore
//   POST   /files/:id/share
//   DELETE /share/:id
//   GET    /share/:token         (public — validates SHA-256 hash & expiry!)
// =====================================================================

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { generateSecureShareToken, isUuid, sanitizeFileName, sha256Hex } from '../_shared/crypto.ts';
import { isShareVersionBound } from '../_shared/shareVersion.ts';

const STORAGE_BUCKET = 'campusdrive-files';
const SIGNED_URL_EXPIRY_SECONDS = 120;

// Simple best-effort in-memory rate limiter per isolate (defense in depth)
const rateBucket = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests = 120, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBucket.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

function getClientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

function normalizeRoute(url: URL): string {
  // Strips /functions/v1/api or /api prefix regardless of deployment routing
  const path = url.pathname
    .replace(/^\/functions\/v1\/api/, '')
    .replace(/^\/api/, '')
    .replace(/\/+$/, '');
  return path || '/';
}

function createUserClient(req: Request): SupabaseClient {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const authHeader = req.headers.get('Authorization') || '';
  return createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
}

function createServiceClient(): SupabaseClient {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });
}

async function requireUser(req: Request) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: errorResponse('Missing or invalid Authorization header.', 401, 'UNAUTHORIZED') };
  }
  const client = createUserClient(req);
  const { data, error } = await client.auth.getUser();
  if (error || !data?.user) {
    return { error: errorResponse('Authentication session is invalid or expired.', 401, 'UNAUTHORIZED') };
  }
  return { user: data.user, client };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const route = normalizeRoute(url);
  const method = req.method;
  const ip = getClientIp(req);

  if (!checkRateLimit(`${ip}:${route.startsWith('/share/') ? 'share' : 'api'}`)) {
    return errorResponse('Too many requests. Please wait a minute and try again.', 429, 'RATE_LIMITED');
  }

  try {
    // -----------------------------------------------------------------
    // GET /health (public health alias)
    // -----------------------------------------------------------------
    if (method === 'GET' && route === '/health') {
      return jsonResponse({
        status: 'healthy',
        service: 'CampusDrive',
        timestamp: new Date().toISOString(),
        backend: { api: 'operational' },
      });
    }

    // -----------------------------------------------------------------
    // GET /share/:token (PUBLIC token-verified access — NO auth required)
    // Never exposes raw tokens; hashes token with SHA-256 and verifies DB.
    // -----------------------------------------------------------------
    const publicShareMatch = route.match(/^\/share\/(cd_[a-f0-9]{64})$/);
    if (method === 'GET' && publicShareMatch) {
      const rawToken = publicShareMatch[1];
      const tokenHash = await sha256Hex(rawToken);
      const admin = createServiceClient();

      const { data: link, error: linkErr } = await admin
        .from('share_links')
        .select(`
          id, file_id, version_id, tenant_id, label, allow_download,
          expires_at, revoked_at, max_accesses, access_count, created_at
        `)
        .eq('token_hash', tokenHash)
        .maybeSingle();

      if (linkErr) {
        console.error('Public share link lookup failed:', {
          code: linkErr.code,
          message: linkErr.message,
        });
        return errorResponse('Unable to verify this share link.', 500, 'DB_ERROR');
      }

      if (!link) {
        return errorResponse('Share link not found or invalid.', 404, 'SHARE_NOT_FOUND');
      }

      if (link.revoked_at) {
        return errorResponse('This share link has been revoked by the owner.', 410, 'SHARE_REVOKED');
      }

      if (new Date(link.expires_at).getTime() <= Date.now()) {
        return errorResponse('This share link has expired.', 410, 'SHARE_EXPIRED');
      }

      if (link.max_accesses !== null && link.access_count >= link.max_accesses) {
        return errorResponse('This share link has reached its maximum view limit.', 410, 'SHARE_LIMIT_REACHED');
      }

      const { data: file } = await admin
        .from('files')
        .select('id, tenant_id, name, category, mime_type, latest_size_bytes, current_version_id, current_version_number, is_deleted')
        .eq('id', link.file_id)
        .maybeSingle();

      if (!file || file.is_deleted || file.tenant_id !== link.tenant_id) {
        return errorResponse('The shared file is no longer available.', 404, 'FILE_NOT_FOUND');
      }

      const targetVersionId = link.version_id || file.current_version_id;
      if (!targetVersionId) {
        return errorResponse('The requested file version is unavailable.', 404, 'VERSION_NOT_FOUND');
      }
      const { data: version } = await admin
        .from('file_versions')
        .select('id, file_id, tenant_id, version_number, storage_path, size_bytes, mime_type, created_at')
        .eq('id', targetVersionId)
        .maybeSingle();

      if (!version || !isShareVersionBound(link, file, version)) {
        return errorResponse('The requested file version is unavailable.', 404, 'VERSION_NOT_FOUND');
      }

      let signedUrl: string | null = null;
      if (link.allow_download) {
        const { data: signed, error: signErr } = await admin.storage
          .from(STORAGE_BUCKET)
          .createSignedUrl(version.storage_path, SIGNED_URL_EXPIRY_SECONDS, {
            download: sanitizeFileName(file.name),
          });
        if (signErr || !signed?.signedUrl) {
          return errorResponse('Unable to generate temporary download URL.', 500, 'STORAGE_ERROR');
        }
        signedUrl = signed.signedUrl;
      }

      const { data: accessRows, error: accessError } = await admin.rpc('claim_share_link_access', {
        p_share_link_id: link.id,
      });
      if (accessError) {
        return errorResponse('Unable to verify share-link access.', 500, 'DB_ERROR');
      }

      const access = Array.isArray(accessRows) ? accessRows[0] : null;
      if (access?.status !== 'ok') {
        if (access?.status === 'revoked') {
          return errorResponse('This share link has been revoked by the owner.', 410, 'SHARE_REVOKED');
        }
        if (access?.status === 'expired') {
          return errorResponse('This share link has expired.', 410, 'SHARE_EXPIRED');
        }
        if (access?.status === 'limit_reached') {
          return errorResponse('This share link has reached its maximum view limit.', 410, 'SHARE_LIMIT_REACHED');
        }
        return errorResponse('Share link not found or invalid.', 404, 'SHARE_NOT_FOUND');
      }

      await admin.from('activity_logs').insert({
        tenant_id: link.tenant_id,
        actor_id: null,
        action: 'share.accessed',
        resource_type: 'share_link',
        resource_id: link.id,
        details: { file_name: file.name, version: version.version_number },
      });

      return jsonResponse({
        share: {
          label: link.label,
          expires_at: link.expires_at,
          allow_download: link.allow_download,
          access_count: access.access_count,
          max_accesses: link.max_accesses,
        },
        file: {
          name: file.name,
          category: file.category,
          mime_type: version.mime_type,
          size_bytes: version.size_bytes,
          version_number: version.version_number,
          uploaded_at: version.created_at,
        },
        signed_url: signedUrl,
        signed_url_expires_in_seconds: SIGNED_URL_EXPIRY_SECONDS,
      });
    }

    // -----------------------------------------------------------------
    // All routes below REQUIRE a verified Supabase Auth session
    // -----------------------------------------------------------------
    const auth = await requireUser(req);
    if ('error' in auth) return auth.error;
    const { user, client } = auth;

    // GET /tenants
    if (method === 'GET' && route === '/tenants') {
      const { data, error } = await client
        .from('tenants')
        .select('id, name, slug, type, description, storage_quota_bytes, max_file_size_bytes, max_versions_per_file, allowed_mime_types, is_variant_verified')
        .order('name');
      if (error) return errorResponse('Failed to load authorized tenants.', 500, 'DB_ERROR');
      return jsonResponse({ tenants: data || [] });
    }

    // GET /storage/usage?tenant_id=...
    if (method === 'GET' && route === '/storage/usage') {
      const tenantId = url.searchParams.get('tenant_id') || '';
      if (!isUuid(tenantId)) return errorResponse('Valid tenant_id query parameter is required.', 400);

      const { data: tenant, error: tErr } = await client
        .from('tenants')
        .select('id, name, storage_quota_bytes, max_file_size_bytes, max_versions_per_file, is_variant_verified')
        .eq('id', tenantId)
        .maybeSingle();
      if (tErr || !tenant) return errorResponse('Tenant not found or access denied.', 403, 'FORBIDDEN');

      const { data: usage } = await client
        .from('storage_usage')
        .select('used_bytes, file_count, version_count, updated_at')
        .eq('tenant_id', tenantId)
        .maybeSingle();

      const used = Number(usage?.used_bytes || 0);
      const quota = Number(tenant.storage_quota_bytes);
      return jsonResponse({
        tenant_id: tenant.id,
        tenant_name: tenant.name,
        quota_bytes: quota,
        used_bytes: used,
        remaining_bytes: Math.max(0, quota - used),
        usage_percent: quota > 0 ? Math.min(100, Number(((used / quota) * 100).toFixed(2))) : 0,
        file_count: usage?.file_count || 0,
        version_count: usage?.version_count || 0,
        max_file_size_bytes: Number(tenant.max_file_size_bytes),
        max_versions_per_file: tenant.max_versions_per_file,
        is_variant_verified: tenant.is_variant_verified,
      });
    }

    // GET /files?tenant_id=...&category=...&search=...
    if (method === 'GET' && route === '/files') {
      const tenantId = url.searchParams.get('tenant_id') || '';
      if (!isUuid(tenantId)) return errorResponse('Valid tenant_id query parameter is required.', 400);

      let query = client
        .from('files')
        .select('id, tenant_id, owner_id, name, original_name, description, category, folder_path, mime_type, current_version_number, current_version_id, latest_size_bytes, total_size_bytes, created_at, updated_at')
        .eq('tenant_id', tenantId)
        .eq('is_deleted', false)
        .order('updated_at', { ascending: false });

      const category = url.searchParams.get('category');
      if (category && category !== 'All') query = query.eq('category', category);

      const search = url.searchParams.get('search')?.trim();
      if (search) query = query.ilike('name', `%${search}%`);

      const { data, error } = await query;
      if (error) return errorResponse('Failed to list files.', 500, 'DB_ERROR');
      return jsonResponse({ files: data || [] });
    }

    // POST /files (expects multipart/form-data with file + tenant_id + metadata)
    if (method === 'POST' && route === '/files') {
      const form = await req.formData();
      const file = form.get('file');
      const tenantId = String(form.get('tenant_id') || '');
      if (!(file instanceof File) || !isUuid(tenantId)) {
        return errorResponse('Fields "file" and valid "tenant_id" are required.', 400);
      }

      const category = String(form.get('category') || 'General');
      const description = String(form.get('description') || '').slice(0, 500);
      const folderPath = String(form.get('folder_path') || '/').slice(0, 120);
      const safeName = sanitizeFileName(String(form.get('name') || file.name));
      const fileId = crypto.randomUUID();
      const storagePath = `${tenantId}/${fileId}/v1_${safeName}`;

      const { error: upErr } = await client.storage
        .from(STORAGE_BUCKET)
        .upload(storagePath, await file.arrayBuffer(), { contentType: file.type || 'application/octet-stream', upsert: false });
      if (upErr) return errorResponse('Storage upload rejected or forbidden.', 403, 'STORAGE_UPLOAD_FAILED');

      const { data: committed, error: rpcErr } = await client.rpc('commit_new_file', {
        p_tenant_id: tenantId,
        p_file_id: fileId,
        p_name: safeName,
        p_original_name: sanitizeFileName(file.name),
        p_description: description,
        p_category: category,
        p_folder_path: folderPath,
        p_mime_type: file.type || 'application/octet-stream',
        p_size_bytes: file.size,
        p_storage_path: storagePath,
        p_checksum_sha256: null,
        p_change_note: String(form.get('change_note') || 'Initial upload'),
      });

      if (rpcErr) {
        await client.storage.from(STORAGE_BUCKET).remove([storagePath]);
        const status = rpcErr.code === '54000' ? 413 : rpcErr.code === '42501' ? 403 : 400;
        return errorResponse(rpcErr.message, status, 'QUOTA_OR_VALIDATION_ERROR');
      }

      return jsonResponse({ file: committed }, 201);
    }

    // GET /files/:id
    const fileIdMatch = route.match(/^\/files\/([0-9a-f-]{36})$/i);
    if (fileIdMatch && isUuid(fileIdMatch[1])) {
      const fileId = fileIdMatch[1];

      if (method === 'GET') {
        const { data: file, error } = await client
          .from('files')
          .select('*')
          .eq('id', fileId)
          .eq('is_deleted', false)
          .maybeSingle();
        if (error || !file) return errorResponse('File not found or access denied.', 404, 'NOT_FOUND');

        const { data: version } = await client
          .from('file_versions')
          .select('*')
          .eq('id', file.current_version_id)
          .maybeSingle();

        let downloadUrl: string | null = null;
        if (version?.storage_path) {
          const { data: signed } = await client.storage
            .from(STORAGE_BUCKET)
            .createSignedUrl(version.storage_path, SIGNED_URL_EXPIRY_SECONDS, { download: file.name });
          downloadUrl = signed?.signedUrl || null;
        }
        return jsonResponse({ file, current_version: version, download_url: downloadUrl });
      }

      if (method === 'PATCH') {
        const body = await req.json();
        const updates: Record<string, unknown> = {};
        if (typeof body.name === 'string' && body.name.trim()) updates.name = sanitizeFileName(body.name);
        if (typeof body.description === 'string') updates.description = body.description.slice(0, 500);
        if (typeof body.category === 'string') updates.category = body.category;
        if (typeof body.folder_path === 'string') updates.folder_path = body.folder_path.slice(0, 120);

        const { data, error } = await client.from('files').update(updates).eq('id', fileId).select().maybeSingle();
        if (error || !data) return errorResponse('Unable to update file or access denied.', 403, 'FORBIDDEN');
        return jsonResponse({ file: data });
      }

      if (method === 'DELETE') {
        const { data: deleted, error: rpcErr } = await client.rpc('delete_file_with_accounting', { p_file_id: fileId });
        if (rpcErr) {
          const status = rpcErr.code === '42501' ? 403 : rpcErr.code === 'P0002' ? 404 : 400;
          return errorResponse(rpcErr.message, status, 'DELETE_FAILED');
        }
        const paths = Array.isArray(deleted?.storage_paths) ? deleted.storage_paths : [];
        if (paths.length > 0) {
          const admin = createServiceClient();
          const { error: storageError } = await admin.storage.from(STORAGE_BUCKET).remove(paths);
          if (storageError) {
            return errorResponse('File metadata was deleted, but storage cleanup failed.', 500, 'STORAGE_CLEANUP_FAILED');
          }
        }
        return jsonResponse({ deleted });
      }
    }

    // GET / POST /files/:id/versions
    const versionsMatch = route.match(/^\/files\/([0-9a-f-]{36})\/versions$/i);
    if (versionsMatch && isUuid(versionsMatch[1])) {
      const fileId = versionsMatch[1];

      if (method === 'GET') {
        const { data, error } = await client
          .from('file_versions')
          .select('*')
          .eq('file_id', fileId)
          .order('version_number', { ascending: false });
        if (error) return errorResponse('Unable to fetch versions.', 403, 'FORBIDDEN');
        return jsonResponse({ versions: data || [] });
      }

      if (method === 'POST') {
        const form = await req.formData();
        const file = form.get('file');
        if (!(file instanceof File)) return errorResponse('Field "file" is required.', 400);

        const { data: existing } = await client
          .from('files')
          .select('id, tenant_id, current_version_number')
          .eq('id', fileId)
          .maybeSingle();
        if (!existing) return errorResponse('File not found or access denied.', 404, 'NOT_FOUND');

        const safeName = sanitizeFileName(file.name);
        const storagePath = `${existing.tenant_id}/${fileId}/v${existing.current_version_number + 1}_${crypto.randomUUID().slice(0, 8)}_${safeName}`;
        const { error: upErr } = await client.storage
          .from(STORAGE_BUCKET)
          .upload(storagePath, await file.arrayBuffer(), { contentType: file.type || 'application/octet-stream', upsert: false });
        if (upErr) return errorResponse('Version upload failed.', 403, 'STORAGE_UPLOAD_FAILED');

        const { data: committed, error: rpcErr } = await client.rpc('commit_file_version', {
          p_file_id: fileId,
          p_storage_path: storagePath,
          p_size_bytes: file.size,
          p_mime_type: file.type || 'application/octet-stream',
          p_checksum_sha256: null,
          p_change_note: String(form.get('change_note') || 'Updated version'),
        });

        if (rpcErr) {
          await client.storage.from(STORAGE_BUCKET).remove([storagePath]);
          return errorResponse(rpcErr.message, rpcErr.code === '54000' ? 413 : 403, 'VERSION_FAILED');
        }
        return jsonResponse({ version: committed }, 201);
      }
    }

    // POST /files/:id/versions/:versionId/restore
    const restoreMatch = route.match(/^\/files\/([0-9a-f-]{36})\/versions\/([0-9a-f-]{36})\/restore$/i);
    if (method === 'POST' && restoreMatch && isUuid(restoreMatch[1]) && isUuid(restoreMatch[2])) {
      const { data, error } = await client.rpc('restore_file_version', {
        p_file_id: restoreMatch[1],
        p_source_version_id: restoreMatch[2],
      });
      if (error) return errorResponse(error.message, 403, 'RESTORE_FAILED');
      return jsonResponse({ restored: data });
    }

    // POST /files/:id/share (generates CSPRNG token, stores ONLY SHA-256 hash!)
    const shareCreateMatch = route.match(/^\/files\/([0-9a-f-]{36})\/share$/i);
    if (method === 'POST' && shareCreateMatch && isUuid(shareCreateMatch[1])) {
      const fileId = shareCreateMatch[1];
      const body = await req.json().catch(() => ({}));
      const expiresInHours = Math.min(Math.max(Number(body.expires_in_hours || 24), 1), 24 * 30);
      const expiresAt = new Date(Date.now() + expiresInHours * 3600 * 1000).toISOString();

      const { data: file } = await client
        .from('files')
        .select('id, tenant_id, name, current_version_id')
        .eq('id', fileId)
        .eq('is_deleted', false)
        .maybeSingle();
      if (!file) return errorResponse('File not found or access denied.', 404, 'NOT_FOUND');

      const versionId = body.version_id || file.current_version_id;
      if (versionId) {
        if (!isUuid(versionId)) {
          return errorResponse('Selected file version is invalid.', 400, 'INVALID_VERSION');
        }
        const { data: version, error: versionError } = await client
          .from('file_versions')
          .select('id')
          .eq('id', versionId)
          .eq('file_id', file.id)
          .eq('tenant_id', file.tenant_id)
          .maybeSingle();
        if (versionError) {
          return errorResponse('Unable to verify the selected file version.', 500, 'DB_ERROR');
        }
        if (!version) {
          return errorResponse('Selected version does not belong to this file.', 400, 'INVALID_VERSION');
        }
      }

      const rawToken = generateSecureShareToken();
      const tokenHash = await sha256Hex(rawToken);
      const tokenPrefix = rawToken.slice(0, 11);

      const { data: link, error } = await client
        .from('share_links')
        .insert({
          file_id: file.id,
          version_id: versionId,
          tenant_id: file.tenant_id,
          created_by: user.id,
          token_hash: tokenHash,
          token_prefix: tokenPrefix,
          label: String(body.label || '').slice(0, 120),
          allow_download: body.allow_download !== false,
          expires_at: expiresAt,
          max_accesses: body.max_accesses ? Number(body.max_accesses) : null,
        })
        .select('id, file_id, token_prefix, label, allow_download, expires_at, max_accesses, created_at')
        .single();

      if (error) return errorResponse('Could not create share link.', 403, 'SHARE_CREATE_FAILED');

      await client.from('activity_logs').insert({
        tenant_id: file.tenant_id,
        actor_id: user.id,
        action: 'share.created',
        resource_type: 'share_link',
        resource_id: link.id,
        details: { file_name: file.name, expires_at: expiresAt },
      });

      // Return raw token ONCE at creation time — it is NEVER stored in plaintext.
      return jsonResponse({ share_link: link, token: rawToken }, 201);
    }

    // DELETE /share/:id (revoke share link)
    const shareRevokeMatch = route.match(/^\/share\/([0-9a-f-]{36})$/i);
    if (method === 'DELETE' && shareRevokeMatch && isUuid(shareRevokeMatch[1])) {
      const { data, error } = await client
        .from('share_links')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', shareRevokeMatch[1])
        .select('id, revoked_at')
        .maybeSingle();
      if (error || !data) return errorResponse('Unable to revoke share link.', 403, 'FORBIDDEN');
      return jsonResponse({ revoked: data });
    }

    return errorResponse(`Route not found: ${method} ${route}`, 404, 'ROUTE_NOT_FOUND');
  } catch {
    return errorResponse('An unexpected server error occurred.', 500, 'INTERNAL_ERROR');
  }
});
