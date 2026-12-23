-- ---------------------------------------------------------------------
-- 1. Restrict direct Storage deletes to tenant admins, file owners,
--    and uploaders cleaning up objects that were never committed.
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "campusdrive_storage_delete_tenant" ON storage.objects;
DROP POLICY IF EXISTS "campusdrive_storage_delete_owner_or_admin" ON storage.objects;
CREATE POLICY "campusdrive_storage_delete_owner_or_admin"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'campusdrive-files'
    AND CASE
      WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN
        public.is_tenant_member(((storage.foldername(name))[1])::uuid)
        AND (
          public.is_tenant_admin(((storage.foldername(name))[1])::uuid)
          OR EXISTS (
            SELECT 1
            FROM public.files f
            WHERE lower(f.id::text) = lower((storage.foldername(name))[2])
              AND f.tenant_id::text = lower((storage.foldername(name))[1])
              AND f.owner_id = (SELECT auth.uid())
          )
          OR (
            owner = (SELECT auth.uid())
            AND NOT EXISTS (
              SELECT 1
              FROM public.file_versions fv
              WHERE fv.storage_path = name
            )
          )
        )
      ELSE false
    END
  );

-- Serialize the first-tenant membership check per profile row.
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

  PERFORM 1
  FROM public.profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.' USING ERRCODE = '23503';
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
