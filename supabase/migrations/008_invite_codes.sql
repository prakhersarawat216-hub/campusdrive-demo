CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.tenant_invite_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'tenant_admin')),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  max_uses integer NOT NULL DEFAULT 1 CHECK (max_uses > 0),
  use_count integer NOT NULL DEFAULT 0 CHECK (use_count >= 0),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tenant_invite_codes_tenant
  ON public.tenant_invite_codes(tenant_id, created_at DESC);

ALTER TABLE public.tenant_invite_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_invite_codes_admin_select" ON public.tenant_invite_codes;
CREATE POLICY "tenant_invite_codes_admin_select"
  ON public.tenant_invite_codes FOR SELECT
  TO authenticated
  USING (public.is_tenant_admin(tenant_id));

CREATE OR REPLACE FUNCTION public.create_tenant_invite_code(
  p_tenant_id uuid,
  p_role text DEFAULT 'member',
  p_expiry_hours integer DEFAULT 168,
  p_max_uses integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text;
  v_row public.tenant_invite_codes;
BEGIN
  IF v_uid IS NULL OR NOT public.is_tenant_admin(p_tenant_id) THEN
    RAISE EXCEPTION 'Forbidden: Tenant Admin or Super Admin access required.' USING ERRCODE = '42501';
  END IF;
  IF p_role NOT IN ('member', 'tenant_admin') THEN
    RAISE EXCEPTION 'Invalid invite role.' USING ERRCODE = '22023';
  END IF;
  IF p_expiry_hours < 1 OR p_expiry_hours > 720 THEN
    RAISE EXCEPTION 'Invite expiry must be between 1 and 720 hours.' USING ERRCODE = '22023';
  END IF;
  IF p_max_uses < 1 OR p_max_uses > 1000 THEN
    RAISE EXCEPTION 'Invite use limit must be between 1 and 1000.' USING ERRCODE = '22023';
  END IF;

  v_code := upper(substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 16));

  INSERT INTO public.tenant_invite_codes (
    tenant_id, code, role, created_by, expires_at, max_uses
  )
  VALUES (
    p_tenant_id, v_code, p_role, v_uid,
    now() + (p_expiry_hours || ' hours')::interval,
    p_max_uses
  )
  RETURNING * INTO v_row;

  INSERT INTO public.activity_logs (
    tenant_id, actor_id, action, resource_type, resource_id, details
  )
  VALUES (
    p_tenant_id, v_uid, 'member.invite_created', 'tenant_invite',
    v_row.id, jsonb_build_object('role', p_role, 'expires_at', v_row.expires_at)
  );

  RETURN jsonb_build_object(
    'id', v_row.id,
    'code', v_row.code,
    'tenant_id', v_row.tenant_id,
    'role', v_row.role,
    'expires_at', v_row.expires_at,
    'max_uses', v_row.max_uses
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_tenant_invite_code(uuid, text, integer, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_tenant_invite_code(p_invite_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.tenant_invite_codes;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row
  FROM public.tenant_invite_codes
  WHERE id = p_invite_id;

  IF NOT FOUND OR NOT public.is_tenant_admin(v_row.tenant_id) THEN
    RAISE EXCEPTION 'Forbidden: Tenant Admin or Super Admin access required.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.tenant_invite_codes
  SET revoked_at = COALESCE(revoked_at, now())
  WHERE id = p_invite_id
  RETURNING * INTO v_row;

  RETURN jsonb_build_object('id', v_row.id, 'revoked', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.revoke_tenant_invite_code(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.consume_tenant_invite_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.tenant_invite_codes;
  v_tenant public.tenants;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row
  FROM public.tenant_invite_codes
  WHERE upper(code) = upper(trim(p_code))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invite code not found.' USING ERRCODE = 'P0002';
  END IF;
  IF v_row.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Invite code has been revoked.' USING ERRCODE = '22023';
  END IF;
  IF v_row.expires_at <= now() THEN
    RAISE EXCEPTION 'Invite code has expired.' USING ERRCODE = '22023';
  END IF;
  IF v_row.use_count >= v_row.max_uses THEN
    RAISE EXCEPTION 'Invite code has reached its use limit.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE id = v_row.tenant_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invite tenant is not active.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.tenant_members (tenant_id, user_id, role)
  VALUES (v_row.tenant_id, v_uid, v_row.role)
  ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  UPDATE public.tenant_invite_codes
  SET use_count = use_count + 1
  WHERE id = v_row.id;

  INSERT INTO public.activity_logs (
    tenant_id, actor_id, action, resource_type, resource_id, details
  )
  VALUES (
    v_row.tenant_id, v_uid, 'member.joined', 'tenant', v_row.tenant_id,
    jsonb_build_object('role', v_row.role, 'invite_code_id', v_row.id)
  );

  RETURN jsonb_build_object(
    'tenant_id', v_row.tenant_id,
    'tenant_name', v_tenant.name,
    'role', v_row.role
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.consume_tenant_invite_code(text) TO authenticated;
