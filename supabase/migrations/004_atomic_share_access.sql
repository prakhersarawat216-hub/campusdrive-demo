-- Atomically consume a public-share access slot under a row lock.
CREATE OR REPLACE FUNCTION public.claim_share_link_access(p_share_link_id uuid)
RETURNS TABLE (status text, access_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_link public.share_links%ROWTYPE;
BEGIN
  SELECT * INTO v_link
  FROM public.share_links
  WHERE id = p_share_link_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::integer;
    RETURN;
  END IF;

  IF v_link.revoked_at IS NOT NULL THEN
    RETURN QUERY SELECT 'revoked'::text, NULL::integer;
    RETURN;
  END IF;

  IF v_link.expires_at <= now() THEN
    RETURN QUERY SELECT 'expired'::text, NULL::integer;
    RETURN;
  END IF;

  IF v_link.max_accesses IS NOT NULL AND v_link.access_count >= v_link.max_accesses THEN
    RETURN QUERY SELECT 'limit_reached'::text, NULL::integer;
    RETURN;
  END IF;

  UPDATE public.share_links
  SET access_count = v_link.access_count + 1,
      last_accessed_at = now()
  WHERE id = v_link.id;

  RETURN QUERY SELECT 'ok'::text, v_link.access_count + 1;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_share_link_access(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_share_link_access(uuid) TO service_role;
