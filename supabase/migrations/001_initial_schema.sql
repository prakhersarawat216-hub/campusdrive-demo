-- =====================================================================
-- CampusDrive — Migration 001: Core Multi-Tenant PostgreSQL Schema
-- Subject: Fundamental Cloud Computing (25VA302) | ABES Engineering College
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. PROFILES (extends Supabase auth.users)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT '',
  roll_number text,
  section text,
  is_super_admin boolean NOT NULL DEFAULT false,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 2. TENANTS (each department or student club is an isolated tenant)
-- IMPORTANT: Personal variant limits MUST be updated from your official
-- 25VA302 problem statement PDF. Seed rows start with conservative
-- configurable values marked is_variant_verified = false.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  type text NOT NULL CHECK (type IN ('department', 'club')),
  description text NOT NULL DEFAULT '',
  storage_quota_bytes bigint NOT NULL CHECK (storage_quota_bytes > 0),
  max_file_size_bytes bigint NOT NULL CHECK (max_file_size_bytes > 0 AND max_file_size_bytes <= storage_quota_bytes),
  max_versions_per_file integer NOT NULL DEFAULT 10 CHECK (max_versions_per_file >= 1),
  allowed_mime_types text[] NOT NULL DEFAULT ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'text/csv',
    'text/markdown',
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/zip'
  ],
  is_variant_verified boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 3. TENANT_MEMBERS (authorization link between users and tenants)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenant_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('tenant_admin', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_members_user ON public.tenant_members(user_id);
CREATE INDEX IF NOT EXISTS idx_tenant_members_tenant ON public.tenant_members(tenant_id);

-- ---------------------------------------------------------------------
-- 4. STORAGE_USAGE (authoritative server-side quota accounting per tenant)
-- Locked via SELECT ... FOR UPDATE inside RPCs to avoid race conditions.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.storage_usage (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  used_bytes bigint NOT NULL DEFAULT 0 CHECK (used_bytes >= 0),
  file_count integer NOT NULL DEFAULT 0 CHECK (file_count >= 0),
  version_count integer NOT NULL DEFAULT 0 CHECK (version_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 5. FILES (metadata ONLY — binary objects live in Supabase Storage)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  name text NOT NULL,
  original_name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'General' CHECK (category IN (
    'General', 'Lecture Notes', 'Lab Manuals', 'Assignments', 'Presentations',
    'Datasets', 'Images', 'Reports', 'Code Archives', 'Club Assets'
  )),
  folder_path text NOT NULL DEFAULT '/',
  mime_type text NOT NULL,
  current_version_number integer NOT NULL DEFAULT 1 CHECK (current_version_number >= 1),
  current_version_id uuid,
  latest_size_bytes bigint NOT NULL CHECK (latest_size_bytes >= 0),
  total_size_bytes bigint NOT NULL CHECK (total_size_bytes >= 0),
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_files_tenant_active ON public.files(tenant_id, is_deleted, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_files_owner ON public.files(owner_id);
CREATE INDEX IF NOT EXISTS idx_files_category ON public.files(tenant_id, category);

-- ---------------------------------------------------------------------
-- 6. FILE_VERSIONS (immutable history — never silently overwrite!)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.file_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id uuid NOT NULL REFERENCES public.files(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  storage_path text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes >= 0),
  mime_type text NOT NULL,
  checksum_sha256 text,
  change_note text NOT NULL DEFAULT 'Initial upload',
  reuses_storage boolean NOT NULL DEFAULT false,
  restored_from_version integer,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (file_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_file_versions_file ON public.file_versions(file_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_file_versions_tenant ON public.file_versions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_file_versions_storage_path ON public.file_versions(storage_path);

ALTER TABLE public.files
  DROP CONSTRAINT IF EXISTS fk_files_current_version;
ALTER TABLE public.files
  ADD CONSTRAINT fk_files_current_version
  FOREIGN KEY (current_version_id) REFERENCES public.file_versions(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------
-- 7. SHARE_LINKS (stores SHA-256 token HASH, never the raw secret token)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.share_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id uuid NOT NULL REFERENCES public.files(id) ON DELETE CASCADE,
  version_id uuid REFERENCES public.file_versions(id) ON DELETE SET NULL,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  token_prefix text NOT NULL,
  label text NOT NULL DEFAULT '',
  allow_download boolean NOT NULL DEFAULT true,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  max_accesses integer CHECK (max_accesses IS NULL OR max_accesses > 0),
  access_count integer NOT NULL DEFAULT 0 CHECK (access_count >= 0),
  last_accessed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_share_links_tenant ON public.share_links(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_share_links_file ON public.share_links(file_id);
CREATE INDEX IF NOT EXISTS idx_share_links_token_hash ON public.share_links(token_hash);

-- ---------------------------------------------------------------------
-- 8. ACTIVITY_LOGS (audit trail for uploads, downloads, shares, deletes)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_tenant_time ON public.activity_logs(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_actor ON public.activity_logs(actor_id);

-- ---------------------------------------------------------------------
-- Triggers: keep updated_at fresh & auto-create storage_usage + profile
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_tenants_updated_at ON public.tenants;
CREATE TRIGGER trg_tenants_updated_at
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_files_updated_at ON public.files;
CREATE TRIGGER trg_files_updated_at
  BEFORE UPDATE ON public.files
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Automatically initialize storage_usage when a new tenant is created
CREATE OR REPLACE FUNCTION public.handle_new_tenant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.storage_usage (tenant_id, used_bytes, file_count, version_count)
  VALUES (NEW.id, 0, 0, 0)
  ON CONFLICT (tenant_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tenants_init_usage ON public.tenants;
CREATE TRIGGER trg_tenants_init_usage
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_tenant();

-- Automatically create a profile row when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, roll_number, section)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(COALESCE(NEW.email, ''), '@', 1)),
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data ->> 'roll_number', '')), ''),
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data ->> 'section', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
