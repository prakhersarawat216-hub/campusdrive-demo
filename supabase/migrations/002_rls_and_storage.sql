-- =====================================================================
-- CampusDrive — Migration 002: Row Level Security & Storage Bucket
-- Enforces strict multi-tenant isolation at the DATABASE level!
-- Even if frontend checks are bypassed, Tenant A can NEVER access Tenant B.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER avoids infinite RLS recursion)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT p.is_super_admin FROM public.profiles p WHERE p.id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_member(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.tenant_members tm
      WHERE tm.tenant_id = p_tenant_id
        AND tm.user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_admin(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.tenant_members tm
      WHERE tm.tenant_id = p_tenant_id
        AND tm.user_id = auth.uid()
        AND tm.role = 'tenant_admin'
    );
$$;

-- Enable RLS on ALL tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storage_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.file_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- PROFILES policies
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_own_or_same_tenant" ON public.profiles;
CREATE POLICY "profiles_select_own_or_same_tenant"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.tenant_members my_tm
      JOIN public.tenant_members other_tm ON my_tm.tenant_id = other_tm.tenant_id
      WHERE my_tm.user_id = auth.uid()
        AND other_tm.user_id = profiles.id
    )
  );

DROP POLICY IF EXISTS "profiles_update_own_safe" ON public.profiles;
CREATE POLICY "profiles_update_own_safe"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    -- Prevent ordinary users from escalating themselves to Super Admin!
    AND is_super_admin = (SELECT p.is_super_admin FROM public.profiles p WHERE p.id = auth.uid())
  );

-- ---------------------------------------------------------------------
-- TENANTS policies
-- ---------------------------------------------------------------------
-- Public catalog read of active tenant names/types ONLY for registration picker?
-- Authenticated users see tenants they belong to (plus active list via RPC).
DROP POLICY IF EXISTS "tenants_select_authorized" ON public.tenants;
CREATE POLICY "tenants_select_authorized"
  ON public.tenants FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(id));

DROP POLICY IF EXISTS "tenants_insert_super_admin" ON public.tenants;
CREATE POLICY "tenants_insert_super_admin"
  ON public.tenants FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "tenants_update_super_admin" ON public.tenants;
CREATE POLICY "tenants_update_super_admin"
  ON public.tenants FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- ---------------------------------------------------------------------
-- TENANT_MEMBERS policies
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "tenant_members_select_same_tenant" ON public.tenant_members;
CREATE POLICY "tenant_members_select_same_tenant"
  ON public.tenant_members FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "tenant_members_insert_admin" ON public.tenant_members;
CREATE POLICY "tenant_members_insert_admin"
  ON public.tenant_members FOR INSERT
  TO authenticated
  WITH CHECK (public.is_tenant_admin(tenant_id));

DROP POLICY IF EXISTS "tenant_members_update_admin" ON public.tenant_members;
CREATE POLICY "tenant_members_update_admin"
  ON public.tenant_members FOR UPDATE
  TO authenticated
  USING (public.is_tenant_admin(tenant_id))
  WITH CHECK (public.is_tenant_admin(tenant_id));

DROP POLICY IF EXISTS "tenant_members_delete_admin" ON public.tenant_members;
CREATE POLICY "tenant_members_delete_admin"
  ON public.tenant_members FOR DELETE
  TO authenticated
  USING (public.is_tenant_admin(tenant_id));

-- ---------------------------------------------------------------------
-- STORAGE_USAGE policies (read-only for members; mutated ONLY via RPC)
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "storage_usage_select_member" ON public.storage_usage;
CREATE POLICY "storage_usage_select_member"
  ON public.storage_usage FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

-- ---------------------------------------------------------------------
-- FILES policies
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "files_select_tenant_member" ON public.files;
CREATE POLICY "files_select_tenant_member"
  ON public.files FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "files_insert_tenant_member" ON public.files;
CREATE POLICY "files_insert_tenant_member"
  ON public.files FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_tenant_member(tenant_id)
    AND owner_id = auth.uid()
  );

DROP POLICY IF EXISTS "files_update_owner_or_admin" ON public.files;
CREATE POLICY "files_update_owner_or_admin"
  ON public.files FOR UPDATE
  TO authenticated
  USING (
    public.is_tenant_member(tenant_id)
    AND (owner_id = auth.uid() OR public.is_tenant_admin(tenant_id))
  )
  WITH CHECK (
    public.is_tenant_member(tenant_id)
  );

DROP POLICY IF EXISTS "files_delete_owner_or_admin" ON public.files;
CREATE POLICY "files_delete_owner_or_admin"
  ON public.files FOR DELETE
  TO authenticated
  USING (
    public.is_tenant_member(tenant_id)
    AND (owner_id = auth.uid() OR public.is_tenant_admin(tenant_id))
  );

-- Prevent direct client tampering with immutable ownership/tenant columns on files
CREATE OR REPLACE FUNCTION public.guard_files_immutable_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.tenant_id <> OLD.tenant_id OR NEW.owner_id <> OLD.owner_id THEN
    RAISE EXCEPTION 'Forbidden: tenant_id and owner_id cannot be modified.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_files_guard_immutable ON public.files;
CREATE TRIGGER trg_files_guard_immutable
  BEFORE UPDATE ON public.files
  FOR EACH ROW EXECUTE FUNCTION public.guard_files_immutable_columns();

-- ---------------------------------------------------------------------
-- FILE_VERSIONS policies
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "file_versions_select_member" ON public.file_versions;
CREATE POLICY "file_versions_select_member"
  ON public.file_versions FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "file_versions_insert_member" ON public.file_versions;
CREATE POLICY "file_versions_insert_member"
  ON public.file_versions FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_tenant_member(tenant_id)
    AND uploaded_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.files f
      WHERE f.id = file_versions.file_id
        AND f.tenant_id = file_versions.tenant_id
    )
  );

-- ---------------------------------------------------------------------
-- SHARE_LINKS policies (never expose to other tenants)
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "share_links_select_member" ON public.share_links;
CREATE POLICY "share_links_select_member"
  ON public.share_links FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "share_links_insert_member" ON public.share_links;
CREATE POLICY "share_links_insert_member"
  ON public.share_links FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_tenant_member(tenant_id)
    AND created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.files f
      WHERE f.id = share_links.file_id
        AND f.tenant_id = share_links.tenant_id
    )
  );

DROP POLICY IF EXISTS "share_links_update_creator_or_admin" ON public.share_links;
CREATE POLICY "share_links_update_creator_or_admin"
  ON public.share_links FOR UPDATE
  TO authenticated
  USING (
    public.is_tenant_member(tenant_id)
    AND (created_by = auth.uid() OR public.is_tenant_admin(tenant_id))
  )
  WITH CHECK (
    public.is_tenant_member(tenant_id)
  );

-- ---------------------------------------------------------------------
-- ACTIVITY_LOGS policies (append-only audit log)
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "activity_logs_select_member" ON public.activity_logs;
CREATE POLICY "activity_logs_select_member"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (public.is_tenant_member(tenant_id));

DROP POLICY IF EXISTS "activity_logs_insert_member" ON public.activity_logs;
CREATE POLICY "activity_logs_insert_member"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_tenant_member(tenant_id)
    AND (actor_id IS NULL OR actor_id = auth.uid())
  );

-- ---------------------------------------------------------------------
-- SUPABASE OBJECT STORAGE: Private bucket organized by {tenant_id}/{file_id}/v{n}_{name}
-- NEVER make this bucket public! Access uses short-lived signed URLs.
-- ---------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('campusdrive-files', 'campusdrive-files', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "campusdrive_storage_read_tenant" ON storage.objects;
CREATE POLICY "campusdrive_storage_read_tenant"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'campusdrive-files'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_tenant_member(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS "campusdrive_storage_insert_tenant" ON storage.objects;
CREATE POLICY "campusdrive_storage_insert_tenant"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'campusdrive-files'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_tenant_member(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS "campusdrive_storage_delete_tenant" ON storage.objects;
CREATE POLICY "campusdrive_storage_delete_tenant"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'campusdrive-files'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.is_tenant_member(((storage.foldername(name))[1])::uuid)
  );
