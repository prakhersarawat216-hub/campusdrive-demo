CREATE OR REPLACE FUNCTION public.guard_share_link_version_binding()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.version_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.file_versions v
    WHERE v.id = NEW.version_id
      AND v.file_id = NEW.file_id
      AND v.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'Share-link version must belong to the same file and tenant.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS share_links_version_binding ON public.share_links;
CREATE TRIGGER share_links_version_binding
  BEFORE INSERT OR UPDATE OF file_id, version_id, tenant_id
  ON public.share_links
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_share_link_version_binding();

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
    AND (
      version_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.file_versions v
        WHERE v.id = share_links.version_id
          AND v.file_id = share_links.file_id
          AND v.tenant_id = share_links.tenant_id
      )
    )
  );
