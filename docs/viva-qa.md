# CampusDrive — Viva Preparation Guide (45 Beginner-Friendly Q&As)

Written for **Prakher Sarawat (`2500320100838`, `CSE25`)** in simple, clear language suitable for a second-year B.Tech viva.

---

### Cloud Fundamentals
1. **What is cloud computing?**  
   Renting computing resources (servers, storage, databases) over the internet on demand instead of buying and maintaining physical hardware.
2. **What is SaaS (Software as a Service)?**  
   Software delivered over the web that users open in a browser without installing anything locally — like Google Drive or CampusDrive.
3. **Compare IaaS, PaaS, and SaaS.**  
   IaaS gives virtual hardware (EC2), PaaS gives a platform to deploy code (Render/Vercel), and SaaS gives a complete ready-to-use app (CampusDrive).
4. **What is multi-tenancy?**  
   One shared application instance serving multiple independent groups (**tenants** — like CSE Dept, AIML Dept, Coding Club) while keeping each group's data strictly isolated.
5. **What multi-tenancy model does CampusDrive use?**  
   Shared database & shared schema with a `tenant_id` column on every tenant-owned table, enforced by PostgreSQL Row Level Security (RLS).
6. **Why is cloud object storage better than saving files inside PostgreSQL rows?**  
   Databases are optimized for small structured metadata and queries. Object storage (Supabase Storage) is built for large binary files, cheaper, faster, and supports signed URLs without bloating database backups.
7. **What is stateless architecture?**  
   The backend server (Edge Function) does not remember past requests in memory. Every request carries its own authentication JWT, so any server instance can handle any request, making scaling easy.
8. **What is the role of Vercel in CampusDrive?**  
   Vercel hosts our compiled React + Vite static frontend on a global CDN over HTTPS and automatically redeploys whenever we push to GitHub.
9. **What is Supabase?**  
   An open-source Backend-as-a-Service built on PostgreSQL that gives us Auth, Database, REST APIs, Object Storage, and Deno Edge Functions in one platform.
10. **What is PostgreSQL?**  
    A powerful open-source relational database supporting ACID transactions, foreign keys, row-level locking (`FOR UPDATE`), and Row Level Security (RLS).

### REST APIs & Architecture
11. **What is a REST API?**  
    An architectural style using HTTP methods (`GET`, `POST`, `PATCH`, `DELETE`) on resource URLs (like `/api/files/:id`) with standard JSON responses and HTTP status codes.
12. **Explain the HTTP status codes used in CampusDrive.**  
    `200` OK, `201` Created, `400` Bad Request, `401` Unauthorized (missing/bad JWT), `403` Forbidden (cross-tenant or non-admin), `404` Not Found, `410` Gone (expired/revoked share link), `413` Payload Too Large / Quota Exceeded, `429` Too Many Requests, `500` Server Error.
13. **Why is the `GET /health` endpoint mandatory?**  
    Monitoring tools and evaluators call `/health` to verify the service is live and its database is reachable without exposing secrets or needing login.
14. **Why doesn't `/health` return database passwords or API keys?**  
    It is publicly accessible; leaking internal credentials or stack traces would be a serious security vulnerability.
15. **What are Supabase Edge Functions?**  
    Lightweight, serverless Deno/TypeScript functions that run close to users on the edge and handle server-side logic like REST routing, share token verification, and secret-key storage signing.
16. **Why do we still use Edge Functions if the frontend talks to Supabase directly?**  
    Operations that need secret credentials (like verifying an unauthenticated public share token using `service_role` key) or custom HTTP endpoints (`/health`, `/api/share/:token`) must run strictly server-side.
17. **What is CORS and why do our Edge Functions return `OPTIONS` responses?**  
    Cross-Origin Resource Sharing lets the Vercel frontend domain legally call the Supabase Edge Functions domain from the browser. Browsers send a preflight `OPTIONS` request first.

### Authentication, Authorization & Security
18. **What is the difference between authentication and authorization?**  
    Authentication verifies **who you are** (login with email/password → JWT). Authorization checks **what you are allowed to access** (are you a member/admin of Tenant A?).
19. **What is a JWT?**  
    A JSON Web Token — a cryptographically signed token issued by Supabase Auth containing the user ID and expiry, sent in the `Authorization: Bearer <token>` header.
20. **Why shouldn't we use `localStorage` to fake login or permissions?**  
    Anyone can open browser DevTools and edit `localStorage`. Real security must validate signed tokens and permissions on the backend and database.
21. **What is Row Level Security (RLS)?**  
    A PostgreSQL feature that automatically attaches a `WHERE` condition to every query so users can only see or modify rows permitted by security policies.
22. **How does CampusDrive stop Tenant A from reading Tenant B's files?**  
    Every table checks `public.is_tenant_member(tenant_id)` in RLS, and Storage checks that the object's first folder matches an authorized `tenant_id`. Even direct API tampering fails.
23. **Why did we use `SECURITY DEFINER` with `SET search_path = public` in RLS helper functions?**  
    Without `SECURITY DEFINER`, querying `tenant_members` inside a policy on `tenant_members` causes infinite recursion. Setting `search_path = public` prevents schema-hijacking attacks.
24. **How do we prevent ordinary users from switching tenants or becoming Super Admin?**  
    `profiles` UPDATE policy checks `is_super_admin` didn't change. `assign_initial_tenant` checks the user has zero existing memberships before inserting into `tenant_members`.
25. **What is a signed URL?**  
    A temporary, cryptographically signed download link for a private file object. In CampusDrive, signed URLs expire after **120 seconds**, so the storage bucket stays private.
26. **Why should we never expose `SUPABASE_SERVICE_ROLE_KEY` in React code?**  
    That key bypasses **all** RLS policies! Anyone viewing the browser bundle would gain full admin control over every tenant's data.
27. **What is the difference between the `anon` key and `service_role` key?**  
    The `anon` key is public and strictly limited by RLS policies. The `service_role` key bypasses RLS and is used only inside server-side Edge Functions.
28. **How do you prevent committing `.env` to GitHub?**  
    `.env` is listed in `.gitignore`, while `.env.example` holds only safe placeholder names.
29. **What security risks does `sanitizeFileName` mitigate?**  
    Path traversal (`../`), illegal Windows/Unix characters, and overly long file names inside storage keys.

### Storage Quotas, Versioning & Share Links
30. **What is a storage quota?**  
    The maximum total bytes a tenant workspace is allowed to consume across all uploaded files and preserved versions.
31. **What happens if two students in the same club upload large files at the exact same millisecond?**  
    That's a **race condition**. CampusDrive prevents quota overflow by locking the tenant's `storage_usage` row with `SELECT ... FOR UPDATE` inside a PostgreSQL transaction — the second upload waits until the first finishes and re-checks remaining space.
32. **What happens if uploading to Storage succeeds, but saving metadata in Postgres fails (e.g., quota exceeded)?**  
    The frontend/API immediately deletes the uploaded orphan object (`storage.remove([storagePath])`) so storage and database stay consistent.
33. **What is file versioning?**  
    Keeping every revision (`v1`, `v2`, `v3`) of a file as an immutable record instead of overwriting older content.
34. **How does Restore work in CampusDrive without losing history or double-counting quota?**  
    `restore_file_version` inserts a **new** version number pointing to the old `storage_path` with `reuses_storage = true`, so storage isn't double-counted and the prior history stays intact.
35. **How does file deletion reclaim storage accurately?**  
    `delete_file_with_accounting` sums only versions where `reuses_storage = false`, subtracts that from `storage_usage.used_bytes`, and returns unique storage paths for removal.
36. **How are expiring share link tokens generated?**  
    Using a CSPRNG (`crypto.getRandomValues` with 32 random bytes = 256 bits of entropy), prefixed with `cd_`.
37. **Why do we store a SHA-256 hash instead of the raw share token?**  
    Just like passwords, if someone read the `share_links` table, they still couldn't reconstruct working share URLs because SHA-256 is a one-way cryptographic hash.
38. **What happens when a share link expires or is revoked?**  
    `GET /api/share/:token` checks `revoked_at`, `expires_at <= now()`, and `access_count >= max_accesses`. It returns HTTP `410 Gone` and does **not** mint a signed URL.
39. **Why is the raw share link shown only once in the UI?**  
    Because the server never stores the plaintext token — it only keeps `token_hash` and a short `token_prefix` for display.

### Scalability, 800 Users & Codebase
40. **Does the free tier guarantee 800 simultaneous active users?**  
    **No.** Free tiers have connection, request, and egress limits and pause after inactivity.
41. **How would you scale CampusDrive to support ~800 students reliably?**  
    (a) CDN caching via Vercel, (b) PgBouncer connection pooling for Postgres, (c) direct browser-to-storage signed URLs to keep Edge Functions lightweight, (d) distributed rate limiting (e.g., Redis/Upstash), (e) load testing with `k6`.
42. **Why do we validate file uploads on both frontend AND backend?**  
    Frontend validation gives instant UX feedback, while backend/database validation guarantees security because users can bypass client-side JavaScript.
43. **How is the database schema organized?**  
    8 tables: `profiles`, `tenants`, `tenant_members`, `storage_usage`, `files`, `file_versions`, `share_links`, and `activity_logs` — normalized with foreign keys, indexes, and unique constraints.
44. **What are the three SQL migrations in `supabase/migrations/`?**  
    `001_initial_schema.sql` (tables & triggers), `002_rls_and_storage.sql` (RLS & private bucket), `003_rpc_functions.sql` (atomic quota, versioning, restore, delete, onboarding RPCs).
45. **How did you test your project without faking results?**  
    Automated unit tests run with Vitest (`npm test` — 17 passing tests for crypto, validation, quotas, and formatters). Live end-to-end checks against Supabase/Vercel are documented clearly in `docs/testing.md` and marked pending until executed on live cloud credentials.
