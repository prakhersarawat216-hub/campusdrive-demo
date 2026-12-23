-- =====================================================================
-- CampusDrive — Migration 003: Atomic Quota, Versioning & Onboarding RPCs
-- All quota mutations acquire SELECT ... FOR UPDATE on storage_usage
-- so concurrent uploads can NEVER exceed the tenant's allocated quota.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Public safe list of active departments/clubs (for registration page)
-- Returns only id, name, slug, type, description — NO private data.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_public_tenants()
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  type text,
  description text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id, t.name, t.slug, t.type, t.description
  FROM public.tenants t
  WHERE t.is_active = true
  ORDER BY t.type ASC, t.name ASC;
$$;

GRANT EXECUTE ON FUNCTION public.list_public_tenants() TO anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Initial tenant onboarding (STRICT: works ONLY if user has 0 memberships!)
-- Ordinary users can NEVER switch tenants after initial assignment.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assign_initial_tenant(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_tenant record;
  v_existing_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_existing_count
  FROM public.tenant_members
  WHERE user_id = v_uid;

  IF v_existing_count > 0 THEN
    RAISE EXCEPTION 'User is already assigned to a tenant. Unauthorized tenant switching is blocked.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE id = p_tenant_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected tenant does not exist or is inactive.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.tenant_members (tenant_id, user_id, role)
  VALUES (p_tenant_id, v_uid, 'member');

  INSERT INTO public.activity_logs (tenant_id, actor_id, action, resource_type, resource_id, details)
  VALUES (
    p_tenant_id, v_uid, 'member.joined', 'tenant', p_tenant_id,
    jsonb_build_object('role', 'member', 'tenant_name', v_tenant.name)
  );

  RETURN jsonb_build_object('tenant_id', p_tenant_id, 'role', 'member', 'tenant_name', v_tenant.name);
END;
$$;

GRANT EXECUTE ON FUNCTION public.assign_initial_tenant(uuid) TO authenticated;

-- ---------------------------------------------------------------------
-- 3. Atomic file creation with quota & file-size validation
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.commit_new_file(
  p_tenant_id uuid,
  p_file_id uuid,
  p_name text,
  p_original_name text,
  p_description text,
  p_category text,
  p_folder_path text,
  p_mime_type text,
  p_size_bytes bigint,
  p_storage_path text,
  p_checksum_sha256 text DEFAULT NULL,
  p_change_note text DEFAULT 'Initial upload'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_tenant record;
  v_usage record;
  v_version_id uuid;
  v_new_used bigint;
  v_actual_size bigint;
BEGIN
  IF v_uid IS NULL OR NOT public.is_tenant_member(p_tenant_id) THEN
    RAISE EXCEPTION 'Forbidden: you are not a member of this tenant.' USING ERRCODE = '42501';
  END IF;

  -- Verify storage path strictly starts with "{tenant_id}/"
  IF split_part(p_storage_path, '/', 1) <> p_tenant_id::text THEN
    RAISE EXCEPTION 'Invalid storage path tenant prefix.' USING ERRCODE = '42501';
  END IF;

  -- Verify uploaded object exists in private bucket and read AUTHORITATIVE size
  -- so a client can NEVER spoof p_size_bytes to bypass quota enforcement!
  SELECT NULLIF(o.metadata ->> 'size', '')::bigint INTO v_actual_size
  FROM storage.objects o
  WHERE o.bucket_id = 'campusdrive-files' AND o.name = p_storage_path;

  IF v_actual_size IS NULL THEN
    RAISE EXCEPTION 'Uploaded file object not found in private storage.' USING ERRCODE = 'P0002';
  END IF;

  IF v_actual_size <= 0 THEN
    RAISE EXCEPTION 'Invalid empty file size.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = p_tenant_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tenant not found or inactive.' USING ERRCODE = '22023';
  END IF;

  IF v_actual_size > v_tenant.max_file_size_bytes THEN
    RAISE EXCEPTION 'File size (% bytes) exceeds tenant max file size limit (% bytes).',
      v_actual_size, v_tenant.max_file_size_bytes
      USING ERRCODE = '22023';
  END IF;

  IF NOT (p_mime_type = ANY(v_tenant.allowed_mime_types)) THEN
    RAISE EXCEPTION 'File type (%) is not permitted for this workspace.', p_mime_type
      USING ERRCODE = '22023';
  END IF;

  -- LOCK storage_usage row to serialize concurrent uploads!
  INSERT INTO public.storage_usage (tenant_id, used_bytes, file_count, version_count)
  VALUES (p_tenant_id, 0, 0, 0)
  ON CONFLICT (tenant_id) DO NOTHING;

  SELECT * INTO v_usage
  FROM public.storage_usage
  WHERE tenant_id = p_tenant_id
  FOR UPDATE;

  v_new_used := v_usage.used_bytes + v_actual_size;
  IF v_new_used > v_tenant.storage_quota_bytes THEN
    RAISE EXCEPTION 'Storage quota exceeded. Remaining: % bytes, attempted upload: % bytes.',
      GREATEST(0, v_tenant.storage_quota_bytes - v_usage.used_bytes), v_actual_size
      USING ERRCODE = '54000';
  END IF;

  INSERT INTO public.files (
    id, tenant_id, owner_id, name, original_name, description, category,
    folder_path, mime_type, current_version_number, latest_size_bytes, total_size_bytes
  )
  VALUES (
    p_file_id, p_tenant_id, v_uid, p_name, p_original_name, COALESCE(p_description, ''),
    COALESCE(p_category, 'General'), COALESCE(p_folder_path, '/'), p_mime_type,
    1, v_actual_size, v_actual_size
  );

  INSERT INTO public.file_versions (
    file_id, tenant_id, version_number, storage_path, size_bytes, mime_type,
    checksum_sha256, change_note, reuses_storage, uploaded_by
  )
  VALUES (
    p_file_id, p_tenant_id, 1, p_storage_path, v_actual_size, p_mime_type,
    p_checksum_sha256, COALESCE(NULLIF(TRIM(p_change_note), ''), 'Initial upload'), false, v_uid
  )
  RETURNING id INTO v_version_id;

  UPDATE public.files
  SET current_version_id = v_version_id
  WHERE id = p_file_id;

  UPDATE public.storage_usage
  SET used_bytes = v_new_used,
      file_count = file_count + 1,
      version_count = version_count + 1,
      updated_at = now()
  WHERE tenant_id = p_tenant_id;

  INSERT INTO public.activity_logs (tenant_id, actor_id, action, resource_type, resource_id, details)
  VALUES (
    p_tenant_id, v_uid, 'file.uploaded', 'file', p_file_id,
    jsonb_build_object('file_name', p_name, 'size_bytes', v_actual_size, 'version', 1, 'mime_type', p_mime_type)
  );

  RETURN jsonb_build_object(
    'file_id', p_file_id,
    'version_id', v_version_id,
    'version_number', 1,
    'used_bytes', v_new_used,
    'quota_bytes', v_tenant.storage_quota_bytes
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.commit_new_file(uuid, uuid, text, text, text, text, text, text, bigint, text, text, text) TO authenticated;

-- ---------------------------------------------------------------------
-- 4. Atomic new file version upload (preserves ALL previous versions)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.commit_file_version(
  p_file_id uuid,
  p_storage_path text,
  p_size_bytes bigint,
  p_mime_type text,
  p_checksum_sha256 text DEFAULT NULL,
  p_change_note text DEFAULT 'Updated version'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_file record;
  v_tenant record;
  v_usage record;
  v_next_version integer;
  v_version_count integer;
  v_version_id uuid;
  v_new_used bigint;
  v_actual_size bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_file FROM public.files WHERE id = p_file_id AND is_deleted = false FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_tenant_member(v_file.tenant_id) THEN
    RAISE EXCEPTION 'Forbidden: cross-tenant version upload blocked.' USING ERRCODE = '42501';
  END IF;

  IF split_part(p_storage_path, '/', 1) <> v_file.tenant_id::text THEN
    RAISE EXCEPTION 'Invalid storage path tenant prefix.' USING ERRCODE = '42501';
  END IF;

  -- Verify uploaded version object exists and read AUTHORITATIVE size from Storage
  SELECT NULLIF(o.metadata ->> 'size', '')::bigint INTO v_actual_size
  FROM storage.objects o
  WHERE o.bucket_id = 'campusdrive-files' AND o.name = p_storage_path;

  IF v_actual_size IS NULL THEN
    RAISE EXCEPTION 'Uploaded version object not found in private storage.' USING ERRCODE = 'P0002';
  END IF;

  IF v_actual_size <= 0 THEN
    RAISE EXCEPTION 'Invalid empty version file size.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_file.tenant_id;

  IF v_actual_size > v_tenant.max_file_size_bytes THEN
    RAISE EXCEPTION 'File size exceeds max file size limit (% bytes).', v_tenant.max_file_size_bytes
      USING ERRCODE = '22023';
  END IF;

  IF NOT (p_mime_type = ANY(v_tenant.allowed_mime_types)) THEN
    RAISE EXCEPTION 'File type (%) is not permitted for this workspace.', p_mime_type
      USING ERRCODE = '22023';
  END IF;

  SELECT COUNT(*), COALESCE(MAX(version_number), 0) + 1
  INTO v_version_count, v_next_version
  FROM public.file_versions
  WHERE file_id = p_file_id;

  IF v_version_count >= v_tenant.max_versions_per_file THEN
    RAISE EXCEPTION 'Maximum version limit (%) reached for this file.', v_tenant.max_versions_per_file
      USING ERRCODE = '54000';
  END IF;

  -- LOCK storage_usage row to prevent race conditions
  SELECT * INTO v_usage
  FROM public.storage_usage
  WHERE tenant_id = v_file.tenant_id
  FOR UPDATE;

  v_new_used := v_usage.used_bytes + v_actual_size;
  IF v_new_used > v_tenant.storage_quota_bytes THEN
    RAISE EXCEPTION 'Storage quota exceeded. Remaining: % bytes, attempted version: % bytes.',
      GREATEST(0, v_tenant.storage_quota_bytes - v_usage.used_bytes), v_actual_size
      USING ERRCODE = '54000';
  END IF;

  INSERT INTO public.file_versions (
    file_id, tenant_id, version_number, storage_path, size_bytes, mime_type,
    checksum_sha256, change_note, reuses_storage, uploaded_by
  )
  VALUES (
    p_file_id, v_file.tenant_id, v_next_version, p_storage_path, v_actual_size, p_mime_type,
    p_checksum_sha256, COALESCE(NULLIF(TRIM(p_change_note), ''), 'Updated version'), false, v_uid
  )
  RETURNING id INTO v_version_id;

  UPDATE public.files
  SET current_version_number = v_next_version,
      current_version_id = v_version_id,
      latest_size_bytes = v_actual_size,
      total_size_bytes = total_size_bytes + v_actual_size,
      mime_type = p_mime_type,
      updated_at = now()
  WHERE id = p_file_id;

  UPDATE public.storage_usage
  SET used_bytes = v_new_used,
      version_count = version_count + 1,
      updated_at = now()
  WHERE tenant_id = v_file.tenant_id;

  INSERT INTO public.activity_logs (tenant_id, actor_id, action, resource_type, resource_id, details)
  VALUES (
    v_file.tenant_id, v_uid, 'file.version_uploaded', 'file', p_file_id,
    jsonb_build_object('file_name', v_file.name, 'version', v_next_version, 'size_bytes', v_actual_size)
  );

  RETURN jsonb_build_object(
    'file_id', p_file_id,
    'version_id', v_version_id,
    'version_number', v_next_version,
    'used_bytes', v_new_used,
    'quota_bytes', v_tenant.storage_quota_bytes
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.commit_file_version(uuid, text, bigint, text, text, text) TO authenticated;

-- ---------------------------------------------------------------------
-- 5. Restore an earlier version (creates a new version pointer, never deletes history)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.restore_file_version(
  p_file_id uuid,
  p_source_version_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_file record;
  v_source record;
  v_tenant record;
  v_next_version integer;
  v_existing_count integer;
  v_new_version_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_file FROM public.files WHERE id = p_file_id AND is_deleted = false FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_tenant_member(v_file.tenant_id) THEN
    RAISE EXCEPTION 'Forbidden.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_source FROM public.file_versions
  WHERE id = p_source_version_id AND file_id = p_file_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source version not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_tenant FROM public.tenants
  WHERE id = v_file.tenant_id AND is_active = true
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tenant not found or inactive.' USING ERRCODE = '22023';
  END IF;

  SELECT COUNT(*) INTO v_existing_count
  FROM public.file_versions
  WHERE file_id = p_file_id;

  IF v_existing_count >= v_tenant.max_versions_per_file THEN
    RAISE EXCEPTION 'Maximum version limit (%) reached for this file.',
      v_tenant.max_versions_per_file
      USING ERRCODE = '54000';
  END IF;

  SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_version
  FROM public.file_versions WHERE file_id = p_file_id;

  -- reuses_storage = true prevents double-counting bytes or double-deleting storage object
  INSERT INTO public.file_versions (
    file_id, tenant_id, version_number, storage_path, size_bytes, mime_type,
    checksum_sha256, change_note, reuses_storage, restored_from_version, uploaded_by
  )
  VALUES (
    p_file_id, v_file.tenant_id, v_next_version, v_source.storage_path, v_source.size_bytes,
    v_source.mime_type, v_source.checksum_sha256,
    'Restored from v' || v_source.version_number, true, v_source.version_number, v_uid
  )
  RETURNING id INTO v_new_version_id;

  UPDATE public.files
  SET current_version_number = v_next_version,
      current_version_id = v_new_version_id,
      latest_size_bytes = v_source.size_bytes,
      mime_type = v_source.mime_type,
      updated_at = now()
  WHERE id = p_file_id;

  UPDATE public.storage_usage
  SET version_count = version_count + 1,
      updated_at = now()
  WHERE tenant_id = v_file.tenant_id;

  INSERT INTO public.activity_logs (tenant_id, actor_id, action, resource_type, resource_id, details)
  VALUES (
    v_file.tenant_id, v_uid, 'file.version_restored', 'file', p_file_id,
    jsonb_build_object('file_name', v_file.name, 'restored_from', v_source.version_number, 'new_version', v_next_version)
  );

  RETURN jsonb_build_object(
    'file_id', p_file_id,
    'version_id', v_new_version_id,
    'version_number', v_next_version,
    'restored_from', v_source.version_number
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.restore_file_version(uuid, uuid) TO authenticated;

-- ---------------------------------------------------------------------
-- 6. Atomic file deletion with accurate storage reclamation
-- Returns unique storage_paths for the caller/Edge Function to purge.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_file_with_accounting(p_file_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_file record;
  v_usage record;
  v_reclaimed_bytes bigint := 0;
  v_deleted_versions integer := 0;
  v_paths text[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_file FROM public.files WHERE id = p_file_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (v_file.owner_id = v_uid OR public.is_tenant_admin(v_file.tenant_id)) THEN
    RAISE EXCEPTION 'Forbidden: only the file owner or tenant admin can delete this file.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_usage
  FROM public.storage_usage
  WHERE tenant_id = v_file.tenant_id
  FOR UPDATE;

  -- Sum only non-reused versions so restored pointers are never double-subtracted
  SELECT
    COALESCE(SUM(CASE WHEN reuses_storage = false THEN size_bytes ELSE 0 END), 0),
    COUNT(*),
    COALESCE(array_agg(DISTINCT storage_path), ARRAY[]::text[])
  INTO v_reclaimed_bytes, v_deleted_versions, v_paths
  FROM public.file_versions
  WHERE file_id = p_file_id;

  DELETE FROM public.files WHERE id = p_file_id;

  UPDATE public.storage_usage
  SET used_bytes = GREATEST(0, used_bytes - v_reclaimed_bytes),
      file_count = GREATEST(0, file_count - 1),
      version_count = GREATEST(0, version_count - v_deleted_versions),
      updated_at = now()
  WHERE tenant_id = v_file.tenant_id;

  INSERT INTO public.activity_logs (tenant_id, actor_id, action, resource_type, resource_id, details)
  VALUES (
    v_file.tenant_id, v_uid, 'file.deleted', 'file', p_file_id,
    jsonb_build_object('file_name', v_file.name, 'reclaimed_bytes', v_reclaimed_bytes, 'versions_removed', v_deleted_versions)
  );

  RETURN jsonb_build_object(
    'deleted_file_id', p_file_id,
    'reclaimed_bytes', v_reclaimed_bytes,
    'storage_paths', to_jsonb(v_paths)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_file_with_accounting(uuid) TO authenticated;

-- ---------------------------------------------------------------------
-- 7. Invite/Add member by email (Tenant Admin or Super Admin only)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.add_tenant_member_by_email(
  p_tenant_id uuid,
  p_email text,
  p_role text DEFAULT 'member'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile record;
BEGIN
  IF v_uid IS NULL OR NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Forbidden: Tenant Admin or Super Admin access required.' USING ERRCODE = '42501';
  END IF;

  IF p_role NOT IN ('tenant_admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE lower(email) = lower(TRIM(p_email));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No registered user found with email %.', p_email USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.tenant_members (tenant_id, user_id, role)
  VALUES (p_tenant_id, v_profile.id, p_role)
  ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  INSERT INTO public.activity_logs (tenant_id, actor_id, action, resource_type, resource_id, details)
  VALUES (
    p_tenant_id, v_uid, 'member.role_updated', 'member', v_profile.id,
    jsonb_build_object('email', v_profile.email, 'role', p_role)
  );

  RETURN jsonb_build_object('user_id', v_profile.id, 'email', v_profile.email, 'role', p_role);
END;
$$;

GRANT EXECUTE ON FUNCTION public.add_tenant_member_by_email(uuid, text, text) TO authenticated;
