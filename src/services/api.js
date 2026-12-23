import { functionsBaseUrl, isSupabaseConfigured, supabase } from '../lib/supabase.js';
import { STORAGE_BUCKET } from '../config/variantConfig.js';
import { computeFileSha256, generateShareToken, sha256Hex } from '../utils/crypto.js';
import { sanitizeFileName } from '../utils/validation.js';

function assertConfigured() {
  if (!isSupabaseConfigured || !supabase) {
    const err = new Error(
      'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.',
    );
    err.code = 'NOT_CONFIGURED';
    throw err;
  }
}

async function rollbackUploadedStorageObject(storagePath, operationError) {
  const { error: cleanupError } = await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
  if (cleanupError) {
    const error = new Error(
      `The operation failed (${operationError.message}), and the uploaded object could not be removed (${cleanupError.message}).`,
    );
    error.code = 'STORAGE_CLEANUP_FAILED';
    error.cause = operationError;
    throw error;
  }
  throw operationError;
}

// ---------------------------------------------------------------------
// Health Endpoint check (calls deployed Edge Function GET /health)
// ---------------------------------------------------------------------
export async function checkHealthEndpoint() {
  if (!functionsBaseUrl || !isSupabaseConfigured) {
    return {
      ok: false,
      status: 0,
      data: {
        status: 'unconfigured',
        service: 'CampusDrive',
        message: 'Configure VITE_SUPABASE_URL in .env to call the live /health Edge Function.',
      },
    };
  }
  const url = `${functionsBaseUrl}/health`;
  const startedAt = performance.now();
  try {
    const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => null);
    return {
      ok: res.ok,
      status: res.status,
      latencyMs: Math.round(performance.now() - startedAt),
      url,
      data,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latencyMs: Math.round(performance.now() - startedAt),
      url,
      data: { status: 'unreachable', message: err.message },
    };
  }
}

// ---------------------------------------------------------------------
// Public Tenant List (safe metadata for registration dropdown)
// ---------------------------------------------------------------------
export async function listPublicTenants() {
  assertConfigured();
  const { data, error } = await supabase.rpc('list_public_tenants');
  if (error) throw error;
  return data || [];
}

// ---------------------------------------------------------------------
// Initial Tenant Assignment (works ONLY once per user — DB-enforced!)
// ---------------------------------------------------------------------
export async function assignInitialTenant(tenantId) {
  assertConfigured();
  const { data, error } = await supabase.rpc('assign_initial_tenant', { p_tenant_id: tenantId });
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------
// Files CRUD & Storage Operations (private bucket + signed URLs!)
// ---------------------------------------------------------------------
export async function fetchTenantFiles(tenantId, { category = 'All', search = '' } = {}) {
  assertConfigured();
  let query = supabase
    .from('files')
    .select(
      'id, tenant_id, owner_id, name, original_name, description, category, folder_path, mime_type, current_version_number, current_version_id, latest_size_bytes, total_size_bytes, created_at, updated_at, owner:profiles!files_owner_id_fkey(id, full_name, email)',
    )
    .eq('tenant_id', tenantId)
    .eq('is_deleted', false)
    .order('updated_at', { ascending: false });

  if (category && category !== 'All') {
    query = query.eq('category', category);
  }
  if (search && search.trim()) {
    query = query.ilike('name', `%${search.trim()}%`);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function fetchFileDetails(fileId) {
  assertConfigured();
  const { data: file, error } = await supabase
    .from('files')
    .select(
      '*, owner:profiles!files_owner_id_fkey(id, full_name, email, roll_number, section)',
    )
    .eq('id', fileId)
    .eq('is_deleted', false)
    .single();
  if (error) throw error;
  return file;
}

export async function fetchFileVersions(fileId) {
  assertConfigured();
  const { data, error } = await supabase
    .from('file_versions')
    .select('*, uploader:profiles!file_versions_uploaded_by_fkey(id, full_name, email)')
    .eq('file_id', fileId)
    .order('version_number', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchTenantVersions(tenantId) {
  assertConfigured();
  const { data, error } = await supabase
    .from('file_versions')
    .select(
      'id, file_id, version_number, size_bytes, mime_type, change_note, reuses_storage, restored_from_version, storage_path, created_at, file:files!file_versions_file_id_fkey(id, name, category), uploader:profiles!file_versions_uploaded_by_fkey(full_name, email)',
    )
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data || [];
}

export async function uploadNewFile({ tenantId, file, name, description, category, folderPath, changeNote, onProgress }) {
  assertConfigured();
  const fileId = crypto.randomUUID();
  const safeName = sanitizeFileName(name || file.name);
  const storagePath = `${tenantId}/${fileId}/v1_${safeName}`;
  const mimeType = file.type || 'application/octet-stream';

  onProgress?.({ percent: 15, stage: 'Computing SHA-256 integrity checksum...' });
  const checksum = await computeFileSha256(file);

  // 1. Upload binary object to PRIVATE Supabase Storage bucket
  onProgress?.({ percent: 45, stage: 'Uploading binary object to private Supabase Storage...' });
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, file, { contentType: mimeType, upsert: false });

  if (uploadError) throw uploadError;

  // 2. Atomically enforce quota, file size, MIME type & record metadata in Postgres
  onProgress?.({ percent: 80, stage: 'Verifying quota lock & saving metadata in PostgreSQL...' });
  const { data, error: rpcError } = await supabase.rpc('commit_new_file', {
    p_tenant_id: tenantId,
    p_file_id: fileId,
    p_name: safeName,
    p_original_name: sanitizeFileName(file.name),
    p_description: description || '',
    p_category: category || 'General',
    p_folder_path: folderPath || '/',
    p_mime_type: mimeType,
    p_size_bytes: file.size,
    p_storage_path: storagePath,
    p_checksum_sha256: checksum,
    p_change_note: changeNote || 'Initial upload',
  });

  if (rpcError) {
    await rollbackUploadedStorageObject(storagePath, rpcError);
  }

  onProgress?.({ percent: 100, stage: 'Upload complete!' });
  return data;
}

export async function uploadFileVersion({ fileRecord, file, changeNote }) {
  assertConfigured();
  const safeName = sanitizeFileName(file.name);
  const nextNum = (fileRecord.current_version_number || 1) + 1;
  const suffix = crypto.randomUUID().slice(0, 8);
  const storagePath = `${fileRecord.tenant_id}/${fileRecord.id}/v${nextNum}_${suffix}_${safeName}`;
  const mimeType = file.type || 'application/octet-stream';
  const checksum = await computeFileSha256(file);

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, file, { contentType: mimeType, upsert: false });
  if (uploadError) throw uploadError;

  const { data, error: rpcError } = await supabase.rpc('commit_file_version', {
    p_file_id: fileRecord.id,
    p_storage_path: storagePath,
    p_size_bytes: file.size,
    p_mime_type: mimeType,
    p_checksum_sha256: checksum,
    p_change_note: changeNote || 'Updated version',
  });

  if (rpcError) {
    await rollbackUploadedStorageObject(storagePath, rpcError);
  }

  return data;
}

export async function restoreVersion(fileId, versionId) {
  assertConfigured();
  const { data, error } = await supabase.rpc('restore_file_version', {
    p_file_id: fileId,
    p_source_version_id: versionId,
  });
  if (error) throw error;
  return data;
}

export async function updateFileMetadata(fileId, tenantId, updates) {
  assertConfigured();
  const clean = {};
  if (updates.name !== undefined) clean.name = sanitizeFileName(updates.name);
  if (updates.description !== undefined) clean.description = String(updates.description).slice(0, 500);
  if (updates.category !== undefined) clean.category = updates.category;
  if (updates.folder_path !== undefined) clean.folder_path = String(updates.folder_path).slice(0, 120);

  const { data, error } = await supabase.from('files').update(clean).eq('id', fileId).select().single();
  if (error) throw error;

  const { data: userData } = await supabase.auth.getUser();
  await supabase.from('activity_logs').insert({
    tenant_id: tenantId,
    actor_id: userData?.user?.id || null,
    action: 'file.renamed',
    resource_type: 'file',
    resource_id: fileId,
    details: clean,
  });

  return data;
}

export async function deleteFileWithStorage(fileId) {
  assertConfigured();
  const { data, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!data.session?.access_token) {
    const error = new Error('Sign in before deleting a file.');
    error.code = 'UNAUTHORIZED';
    throw error;
  }

  const response = await fetch(`${functionsBaseUrl}/api/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${data.session.access_token}` },
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    const error = new Error('The API returned an invalid response while deleting the file.');
    error.code = 'INVALID_API_RESPONSE';
    throw error;
  }

  if (!response.ok) {
    const error = new Error(payload?.error?.message || `File deletion failed (${response.status}).`);
    error.code = payload?.error?.code || 'DELETE_FAILED';
    throw error;
  }
  if (!payload?.deleted || typeof payload.deleted !== 'object') {
    const error = new Error('The API returned an invalid file deletion result.');
    error.code = 'INVALID_API_RESPONSE';
    throw error;
  }
  return payload.deleted;
}

export async function createSignedDownloadUrl(storagePath, downloadName, expiresInSeconds = 120) {
  assertConfigured();
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds, {
      download: sanitizeFileName(downloadName || 'download'),
    });
  if (error) throw error;
  return data.signedUrl;
}

// ---------------------------------------------------------------------
// Storage Usage
// ---------------------------------------------------------------------
export async function fetchStorageUsage(tenantId) {
  assertConfigured();
  const { data, error } = await supabase
    .from('storage_usage')
    .select('*')
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (error) throw error;
  return data || { tenant_id: tenantId, used_bytes: 0, file_count: 0, version_count: 0 };
}

// ---------------------------------------------------------------------
// Expiring Share Links (stores SHA-256 hash ONLY — never raw token!)
// ---------------------------------------------------------------------
export async function fetchShareLinks({ tenantId, fileId = null }) {
  assertConfigured();
  let query = supabase
    .from('share_links')
    .select(
      'id, file_id, version_id, tenant_id, token_prefix, label, allow_download, expires_at, revoked_at, max_accesses, access_count, last_accessed_at, created_at, file:files!share_links_file_id_fkey(id, name, category, mime_type, latest_size_bytes), creator:profiles!share_links_created_by_fkey(full_name, email)',
    )
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false });

  if (fileId) query = query.eq('file_id', fileId);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function createShareLink({ file, versionId = null, label = '', expiresInHours = 24, allowDownload = true, maxAccesses = null }) {
  assertConfigured();
  const rawToken = generateShareToken();
  const tokenHash = await sha256Hex(rawToken);
  const tokenPrefix = rawToken.slice(0, 11);
  const expiresAt = new Date(Date.now() + Number(expiresInHours) * 3600 * 1000).toISOString();

  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('share_links')
    .insert({
      file_id: file.id,
      version_id: versionId || file.current_version_id,
      tenant_id: file.tenant_id,
      created_by: userData.user.id,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      label: label.trim().slice(0, 120),
      allow_download: allowDownload,
      expires_at: expiresAt,
      max_accesses: maxAccesses ? Number(maxAccesses) : null,
    })
    .select('id, file_id, token_prefix, label, allow_download, expires_at, max_accesses, access_count, created_at')
    .single();
  if (error) throw error;

  await supabase.from('activity_logs').insert({
    tenant_id: file.tenant_id,
    actor_id: userData.user.id,
    action: 'share.created',
    resource_type: 'share_link',
    resource_id: data.id,
    details: { file_name: file.name, expires_at: expiresAt },
  });

  return {
    link: data,
    token: rawToken,
    shareUrl: `${window.location.origin}/share/${rawToken}`,
  };
}

export async function revokeShareLink(linkId, tenantId) {
  assertConfigured();
  const { data, error } = await supabase
    .from('share_links')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', linkId)
    .select()
    .single();
  if (error) throw error;

  const { data: userData } = await supabase.auth.getUser();
  await supabase.from('activity_logs').insert({
    tenant_id: tenantId,
    actor_id: userData?.user?.id || null,
    action: 'share.revoked',
    resource_type: 'share_link',
    resource_id: linkId,
    details: {},
  });
  return data;
}

export async function resolvePublicShareToken(token) {
  if (!functionsBaseUrl) {
    throw new Error('Edge Functions base URL is not configured.');
  }
  const res = await fetch(`${functionsBaseUrl}/api/share/${encodeURIComponent(token)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(payload?.error?.message || 'Unable to access this share link.');
    err.status = res.status;
    err.code = payload?.error?.code;
    throw err;
  }
  return payload;
}

// ---------------------------------------------------------------------
// Members & Activity Logs & Admin
// ---------------------------------------------------------------------
export async function fetchTenantMembers(tenantId) {
  assertConfigured();
  const { data, error } = await supabase
    .from('tenant_members')
    .select('id, tenant_id, user_id, role, joined_at, profile:profiles!tenant_members_user_id_fkey(id, full_name, email, roll_number, section, is_super_admin)')
    .eq('tenant_id', tenantId)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function addTenantMemberByEmail(tenantId, email, role = 'member') {
  assertConfigured();
  const { data, error } = await supabase.rpc('add_tenant_member_by_email', {
    p_tenant_id: tenantId,
    p_email: email.trim(),
    p_role: role,
  });
  if (error) throw error;
  return data;
}

export async function removeTenantMember(memberId) {
  assertConfigured();
  const { error } = await supabase.from('tenant_members').delete().eq('id', memberId);
  if (error) throw error;
}

export async function fetchTenantInviteCodes(tenantId) {
  assertConfigured();
  const { data, error } = await supabase
    .from('tenant_invite_codes')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function createTenantInviteCode(tenantId, role = 'member', expiryHours = 168, maxUses = 1) {
  assertConfigured();
  const { data, error } = await supabase.rpc('create_tenant_invite_code', {
    p_tenant_id: tenantId,
    p_role: role,
    p_expiry_hours: expiryHours,
    p_max_uses: maxUses,
  });
  if (error) throw error;
  return data;
}

export async function revokeTenantInviteCode(inviteId) {
  assertConfigured();
  const { data, error } = await supabase.rpc('revoke_tenant_invite_code', {
    p_invite_id: inviteId,
  });
  if (error) throw error;
  return data;
}

export async function consumeTenantInviteCode(code) {
  assertConfigured();
  const { data, error } = await supabase.rpc('consume_tenant_invite_code', {
    p_code: code.trim(),
  });
  if (error) throw error;
  return data;
}

export async function fetchActivityLogs(tenantId, limit = 100) {
  assertConfigured();
  const { data, error } = await supabase
    .from('activity_logs')
    .select('id, tenant_id, actor_id, action, resource_type, resource_id, details, created_at, actor:profiles!activity_logs_actor_id_fkey(full_name, email)')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

export async function fetchAdminOverview() {
  assertConfigured();
  const [{ data: tenants, error: tErr }, { data: usages, error: uErr }] = await Promise.all([
    supabase.from('tenants').select('*').order('name'),
    supabase.from('storage_usage').select('*'),
  ]);
  if (tErr) throw tErr;
  if (uErr) throw uErr;

  const usageMap = new Map((usages || []).map((u) => [u.tenant_id, u]));
  return (tenants || []).map((t) => ({
    ...t,
    usage: usageMap.get(t.id) || { used_bytes: 0, file_count: 0, version_count: 0 },
  }));
}

export async function updateTenantLimits(tenantId, updates) {
  assertConfigured();
  const { data, error } = await supabase
    .from('tenants')
    .update({
      storage_quota_bytes: updates.storage_quota_bytes,
      max_file_size_bytes: updates.max_file_size_bytes,
      max_versions_per_file: updates.max_versions_per_file,
      is_variant_verified: Boolean(updates.is_variant_verified),
    })
    .eq('id', tenantId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function createNewTenant(payload) {
  assertConfigured();
  const { data, error } = await supabase
    .from('tenants')
    .insert({
      name: payload.name.trim(),
      slug: payload.slug.trim().toLowerCase(),
      type: payload.type,
      description: payload.description?.trim() || '',
      storage_quota_bytes: Number(payload.storage_quota_bytes),
      max_file_size_bytes: Number(payload.max_file_size_bytes),
      max_versions_per_file: Number(payload.max_versions_per_file || 10),
      is_variant_verified: Boolean(payload.is_variant_verified),
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateUserProfile(userId, updates) {
  assertConfigured();
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: String(updates.full_name || '').trim(),
      roll_number: updates.roll_number ? String(updates.roll_number).trim() : null,
      section: updates.section ? String(updates.section).trim() : null,
    })
    .eq('id', userId)
    .select()
    .single();
  if (error) throw error;
  return data;
}
