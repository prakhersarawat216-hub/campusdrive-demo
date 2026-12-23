# CampusDrive — Security Implementation

## Controls Implemented

1. **Database-Level Multi-Tenant Isolation (RLS):** Every tenant-owned table enables PostgreSQL Row Level Security (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`). Helper functions (`is_super_admin`, `is_tenant_member`, `is_tenant_admin`) use `SECURITY DEFINER` with `SET search_path = public` to prevent recursion and search-path injection.
2. **Privilege Escalation Prevention:** `profiles` UPDATE policy forbids non-super-admins from toggling `is_super_admin`. `assign_initial_tenant` forbids users who already belong to any tenant from self-switching.
3. **Private Cloud Object Storage:** Bucket `campusdrive-files` is explicitly `public = false`. Storage policies verify folder prefix `storage.foldername(name)[1]` matches a tenant UUID where the caller is a member. Downloads use 120-second signed URLs.
4. **Cryptographic Share Links:** Tokens use 256 bits of CSPRNG entropy (`crypto.getRandomValues`) prefixed with `cd_`. Only the **SHA-256 hash** (`token_hash`) is persisted in PostgreSQL. Server validates expiration (`expires_at`), revocation (`revoked_at`), and `max_accesses` before issuing a short-lived signed URL.
5. **Quota Integrity & Race-Condition Protection:** Atomic PostgreSQL RPCs lock the tenant's `storage_usage` row via `SELECT ... FOR UPDATE`, rejecting oversized files, disallowed MIME types, and quota overflows server-side. Failed metadata commits roll back uploaded storage objects.
6. **Secret Hygiene:** `.env` is ignored in `.gitignore`. Only `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY` exist in client config. `SUPABASE_SERVICE_ROLE_KEY` is restricted exclusively to server-side Supabase Edge Functions.
7. **Safe Error Handling & Input Sanitization:** File names strip path separators and control characters. REST endpoints return generic JSON error envelopes without stack traces or database credentials.
8. **Defense-in-Depth Rate Limiting:** Edge Function includes per-isolate sliding-window rate limiting returning `429 Too Many Requests`.
