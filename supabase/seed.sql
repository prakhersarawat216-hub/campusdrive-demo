-- =====================================================================
-- CampusDrive — Seed Data (ABES Engineering College Departments & Clubs)
-- =====================================================================
-- IMPORTANT WARNING:
-- The numeric quota & max-file-size values below (50 MB / 10 MB) are
-- UNVERIFIED PLACEHOLDERS so the database schema runs cleanly out of
-- the box. Before assessment submission, UPDATE these values to match
-- your EXACT personal variant derived from the last two digits of your
-- roll number in the official 25VA302 problem statement PDF, then set
-- is_variant_verified = true.
-- =====================================================================

INSERT INTO public.tenants (name, slug, type, description, storage_quota_bytes, max_file_size_bytes, max_versions_per_file, is_variant_verified)
VALUES
  ('CSE Department', 'cse-department', 'department', 'Computer Science & Engineering lecture notes, lab manuals, and project archives.', 52428800, 10485760, 10, false),
  ('AIML Department', 'aiml-department', 'department', 'Artificial Intelligence & Machine Learning datasets, notebooks, and coursework.', 52428800, 10485760, 10, false),
  ('Coding Club', 'coding-club', 'club', 'Competitive programming resources, hackathon starter kits, and session slides.', 52428800, 10485760, 10, false),
  ('Robotics Club', 'robotics-club', 'club', 'CAD blueprints, firmware builds, schematics, and competition reports.', 52428800, 10485760, 10, false),
  ('Cultural Club', 'cultural-club', 'club', 'Event posters, media kits, schedules, and performance documentation.', 52428800, 10485760, 10, false)
ON CONFLICT (slug) DO NOTHING;

-- Ensure storage_usage rows exist for all seeded tenants
INSERT INTO public.storage_usage (tenant_id, used_bytes, file_count, version_count)
SELECT id, 0, 0, 0 FROM public.tenants
ON CONFLICT (tenant_id) DO NOTHING;
