-- The public share route uses the server-only service role. Bypassing RLS
-- does not itself grant SQL privileges on tables created by migrations.
GRANT SELECT ON public.share_links, public.files, public.file_versions TO service_role;
GRANT INSERT ON public.activity_logs TO service_role;
