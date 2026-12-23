# CampusDrive — Multi-Tenant SaaS File Vault

> **Fundamental Cloud Computing (25VA302)** · Problem Statement 3 · ABES Engineering College  
> **Student:** Prakher Sarawat | **Roll Number:** `2500320100838` (Last two digits: `38`) | **Section:** `CSE25`

---

## 1. Project Overview
**CampusDrive** is a multi-tenant cloud file-sharing and storage vault built for ABES Engineering College departments and student clubs. Each department or club operates inside a strictly isolated workspace backed by PostgreSQL Row Level Security (RLS), private cloud object storage, atomic quota enforcement, immutable file versioning, and cryptographically hashed expiring share links.

## 2. Problem Statement
Clubs and academic departments need a secure, browser-accessible SaaS vault where authorized members can upload, organize, version, download, and share documents without risking cross-department data leaks or exceeding storage quotas.

## 3. Objectives
- Demonstrate core cloud concepts: **SaaS, multi-tenancy, object storage, REST APIs, stateless design, and cloud security**.
- Enforce tenant isolation at the **database & storage level** (never frontend-only).
- Provide real authentication, atomic storage quotas, version history, and expiring share links.
- Deploy strictly within the **zero-cost free-tier policy**.

## 4. Key Features
- **Authentication & RBAC:** Supabase Auth (register, login, logout, session persistence, password reset) with Super Admin, Tenant Admin, and Member roles.
- **Multi-Tenancy (RLS):** Separate workspaces for CSE Dept, AIML Dept, Coding Club, Robotics Club, and Cultural Club. Ordinary users cannot switch tenants without authorization.
- **Cloud Object Storage:** Private Supabase Storage bucket organized by `{tenant_id}/{file_id}/v{n}_{name}`, downloaded via short-lived signed URLs (120s).
- **Atomic Storage Quotas:** PostgreSQL RPCs lock `storage_usage` rows via `SELECT ... FOR UPDATE` to prevent concurrent uploads from exceeding quota.
- **File Versioning:** Immutable revision history; upload new versions, download older versions, or restore any previous version without overwriting history.
- **Expiring Share Links:** 256-bit CSPRNG tokens (`cd_...`) with **only SHA-256 hashes** stored in PostgreSQL; supports expiry, max access limits, and instant revocation.
- **REST API + `/health`:** Stateless Supabase Edge Functions with safe error handling and public health check endpoint.
- **Modern UI/UX:** Dark navy & blue default theme + clean light theme toggle, responsive sidebar, skeletons, toasts, confirmation dialogs, and empty states.

## 5. Personal Variant Status
- **Roll number:** `2500320100838` (last two digits: **`38`**)
- **Status:** Official numeric formula table from the 25VA302 Problem Statement PDF has **not** yet been supplied to this workspace.
- **Action required before submission:** Update `tenants.storage_quota_bytes`, `tenants.max_file_size_bytes`, and `tenants.max_versions_per_file` in `supabase/seed.sql` (or Admin Console) and `.env` to match your official roll-ending-`38` values, then set `is_variant_verified = true`.

## 6. Technology Stack (Zero-Cost Approved Platforms)
- **Frontend:** React 19, Vite 6, JavaScript ES6+, Tailwind CSS 3, Lucide React, React Router 7
- **Backend:** Supabase (PostgreSQL, Auth, Private Storage, Deno Edge Functions)
- **Deployment:** Vercel (frontend) + Supabase Free Tier (backend)
- **Testing & Tooling:** Vitest, Git, GitHub, Postman

## 7. Cloud Architecture
See full details and 800-student scalability analysis in [`docs/architecture.md`](docs/architecture.md).

```text
User (Browser)
  |
  v
React Frontend on Vercel (HTTPS + CDN)
  |
  +---> Supabase Auth (JWT Authentication)
  +---> Supabase Edge Functions (Stateless REST API + /health)
          |
          +---> PostgreSQL (8 tables + Row Level Security + Atomic RPCs)
          +---> Supabase Object Storage (Private bucket + Signed URLs)
```

## 8. Database Design
Documented in [`docs/database-design.md`](docs/database-design.md).  
Tables: `profiles`, `tenants`, `tenant_members`, `storage_usage`, `files`, `file_versions`, `share_links`, `activity_logs`.

## 9. Project Structure
```text
├── public/                 # Favicon & static assets
├── src/
│   ├── components/         # Reusable UI (Logo, QuotaBar, ShareModal, ConfirmDialog, etc.)
│   ├── config/             # Student metadata & configurable variant config
│   ├── context/            # AuthContext, ThemeContext, ToastContext
│   ├── layouts/            # Responsive AppLayout with sidebar & tenant switcher
│   ├── lib/                # Supabase client initialization
│   ├── pages/              # Required pages, password reset, and public share viewer
│   ├── services/           # Real Supabase & Edge Function API calls
│   ├── utils/              # Formatters, Web Crypto helpers, validators
│   └── App.jsx             # Router & protected routes
├── supabase/
│   ├── migrations/         # 001 schema, 002 RLS/storage, 003-007 RPC/share/access protections
│   ├── functions/          # /health and /api stateless Edge Functions
│   ├── config.toml
│   └── seed.sql            # Starter ABES departments & clubs
├── tests/                  # Vitest automated unit tests (28 passing tests)
├── docs/                   # Architecture, DB, API, Security, Testing, Demo, Viva Q&A
├── .env.example
├── PROJECT_STATUS.md
└── README.md
```

## 10. Installation & Local Development
```bash
npm install
cp .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from your free Supabase project
npm run dev
```

Public routes include `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, and `/share/:token`. A reset link is valid only after Supabase processes the recovery session in the browser.

## 11. Environment Configuration
Never commit `.env`! Never place `SUPABASE_SERVICE_ROLE_KEY` in frontend env vars.

| Variable | Where Used | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | Frontend | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Frontend | Public anon key (protected by RLS) |
| `VITE_FUNCTIONS_BASE_URL` | Frontend (optional) | Defaults to `${VITE_SUPABASE_URL}/functions/v1` |
| `VITE_VARIANT_ID` | Frontend | Official variant identifier for roll ending `38` |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Functions only | Supabase runtime secret used for public share resolution and authorized storage cleanup |

## 12. Deployment Instructions (Zero-Cost Policy)
> **Zero-Cost Rules:** Free tiers only. Never enter a credit/debit card. Never upgrade to paid plans.

### A. Supabase Backend
1. Create a free project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_and_storage.sql`
   - `supabase/migrations/003_rpc_functions.sql`
   - `supabase/migrations/004_atomic_share_access.sql`
   - `supabase/migrations/005_service_role_share_permissions.sql`
   - `supabase/migrations/006_share_version_binding.sql`
   - `supabase/migrations/007_access_control_hardening.sql`
   - `supabase/seed.sql` *(update numeric limits to your official roll-ending-`38` values first!)*
3. Deploy Edge Functions via CLI:
   ```bash
   npx supabase login
   npx supabase link --project-ref <YOUR_PROJECT_REF>
   npx supabase functions deploy health --no-verify-jwt
   npx supabase functions deploy api --no-verify-jwt
   ```
4. Verify health endpoint:
   ```bash
   curl https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/health
   ```

### B. Vercel Frontend
1. Push this repository to GitHub (confirm `.env` is ignored).
2. Import the repository in [vercel.com](https://vercel.com) (Free Hobby plan).
3. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and variant env vars in Vercel Project Settings.
4. Deploy (`vercel.json` handles SPA client-side routing automatically).

## 13. Deployed URLs
- **Frontend URL:** *(Pending Vercel deployment — do not fabricate until live)*
- **Health Endpoint URL:** https://piyqwdnjebezzqvmimxn.supabase.co/functions/v1/health — deployed and verified (`200`, database reachable).
- **API Edge Function:** https://piyqwdnjebezzqvmimxn.supabase.co/functions/v1/api — deployed; public and unauthenticated-guard paths verified. Authenticated file operations still need a valid user session for end-to-end testing.

## 14. API Documentation
See [`docs/api-documentation.md`](docs/api-documentation.md).

## 15. Security Implementation
See [`docs/security.md`](docs/security.md).

## 16. Screenshots
Add genuine screenshots of the live deployed app inside `screenshots/` after deploying to Supabase + Vercel.

## 17. Testing
Run automated unit tests (28 tests in the current suite):
```bash
npm test
npm run build
```
Full 18-scenario manual + automated checklist: [`docs/testing.md`](docs/testing.md).

### Final verification — 2026-12-23
- **Automated tests:** PASS — 28/28 across seven test files (`npm test`).
- **Production build:** PASS — Vite transformed 1,681 modules (`npm run build`).
- **Git diff check:** PASS — `git diff --check` exited successfully after the access-control hardening changes.
- **Browser routes:** PASS — the four requested routes returned HTTP 200 on a stable sequential pass; no errors appeared during that pass. One `useAuth` provider error occurred during a previous rapid route sweep and did not recur on stable route visits or reload.
- **Live Supabase:** PASS — tenant catalog returned 200 with five workspaces; `GET /functions/v1/health` returned 200 JSON and reported the database reachable; POST returned 405 and OPTIONS returned 200.
- **API guards:** PASS — `/api/health` returned 200; unauthenticated `GET /api/files` returned 401 JSON with `UNAUTHORIZED`; CORS preflight returned 200; an unknown share token returned 404 `SHARE_NOT_FOUND`. The Dashboard reported four invocations since deployment and no errors.
- **Share usage limit:** Previously verified live: first access returned 200, next access returned 410 `SHARE_LIMIT_REACHED`; the test fixture was removed. It was not recreated for this final pass because no authenticated session was available.
- **Share-version binding:** Migration 006 is applied; its trigger and RLS insert condition were verified live. The API Edge Function was redeployed with resolver-side file/version/tenant checks. A live mismatched-version fixture was not exercised.
- **Storage access hardening:** PASS — migration 007 was applied and SQL verification confirmed the restricted direct-delete policy and serialized initial-tenant assignment. The API Edge Function was redeployed to authorize deletion through the user-scoped RPC before service-role object cleanup.
- **Storage cleanup failures:** PASS — automated tests cover rollback cleanup, authenticated API deletion requests, missing-session rejection, and cleanup error reporting. Live upload/download/deletion were not tested because they require an authenticated user session.
- **Authentication:** NOT VERIFIED end-to-end. No successful login, logout, persistent session, recovery email delivery, or reset was claimed.
- **Live API checks after deployment:** PASS — `/health` returned 200 with the database reachable; `/api/health` returned 200; unauthenticated `GET /api/files` returned 401; CORS preflight returned 200; unknown share token returned 404.
- **Security review:** The HIGH share-version binding issue and both MEDIUM access-control findings are remediated and deployed. Live authenticated file-operation tests, share-expiry/mismatch fixtures, and concurrent-assignment load testing remain outstanding.

**Readiness: BLOCKED — not READY.** Code-level access-control findings are remediated. Complete real authentication and authenticated file-operation tests with a dedicated inbox controlled by the project owner, verify the required share edge cases, and supply official roll-ending-`38` quota values. Never share a password or email link/token in chat. See [`PROJECT_STATUS.md`](PROJECT_STATUS.md) for the full evidence and blockers.

### 2026-12-23 Deployment Verification

**Live route and browser evidence:** `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, and unauthenticated `/dashboard` redirect behavior were rendered in the local browser. `/dashboard` redirected to `/login`.

**Live backend evidence:** Health and API health returned HTTP 200; unauthenticated file requests returned HTTP 401 `UNAUTHORIZED`; CORS preflight returned 200; an unknown share token returned 404 `SHARE_NOT_FOUND`.

**Authentication/recovery evidence:** The implementation is configured for persisted, refreshable sessions and in-browser recovery. No successful login, logout, email confirmation, recovery-email delivery, or password reset is claimed. These require an owner-controlled confirmed test inbox and real browser interaction.

**Storage evidence:** The private bucket and RPC/storage authorization code are in place, and storage-cleanup unit tests pass. Authenticated upload, signed download, deletion, private-file denial, and quota tests require a real Supabase session and remain unverified.

**Quota evidence:** The only tenant quota values currently in the database are 50 MB quota, 10 MB max file, and 10 versions per file in `supabase/seed.sql`; they are explicitly unverified placeholders. Official Supabase Free-plan platform limits are 1 GB file storage, 500 MB database, 5 GB egress, and 50,000 MAU according to the official [Supabase pricing page](https://supabase.com/pricing). The project's actual plan and usage must be confirmed in the Supabase Dashboard; do not treat public plan limits as a dashboard screenshot substitute.

### Owner-Dependent Verification — 2026-12-23

The official 25VA302 roll-ending-38 PDF/formula table was not present in the workspace. No official quota value was invented or applied, and `is_variant_verified` remains false.

Password recovery now detects whether a Supabase recovery session is active, but live email delivery and password replacement require the project owner to open a real recovery link in a dedicated browser profile.

Authenticated upload, download, deletion, private storage, quota exhaustion, and cross-tenant tests require two dedicated confirmed accounts. Vercel CLI is installed but `npx vercel whoami` reports Logged out; no deployment URL or live production deployment is claimed.

### Evidence status — 2026-12-23

- Official formula source: **BLOCKED** — no PDF or formula file was found in the workspace.
- Roll-ending-38 quotas: **BLOCKED** — no formula or verified value was applied.
- Vercel authentication: **FAIL** — `npx vercel whoami` returned `Logged out`.
- Vercel deployment: **BLOCKED** — no verified account, project link, or production hostname exists.
- Live authentication and file operations: **BLOCKED** — no dedicated sessions or test accounts were created.

### Automated security audit — 2026-12-23

- Migration 002 tenant-member RLS: PASS by policy review.
- Migration 006 share-version binding: PASS by policy review.
- Migration 007 Storage deletion hardening: PASS by policy review.
- Policy regression coverage: PASS.
- Live two-account cross-tenant authorization: BLOCKED pending dedicated accounts.

### Owner evidence recheck — 2026-12-23

Vercel owner authorization is not considered verified because `npx vercel whoami` returned `Logged out`. No deployment or hostname was created.

The supplied quota text was not an authoritative 25VA302 source, and no PDF/formula file was found. Quota placeholders remain unchanged and `is_variant_verified=false`.

### Security audit and owner checklist — 2026-12-23

- RLS is enabled and tenant-member checks protect tables and private Storage paths.
- Migration 007 restricts direct Storage deletion to tenant admins, file owners, or eligible uncommitted uploads.
- Migration 006 binds share versions to the same file and tenant.
- Added 4 cross-tenant policy regression tests; this is not a substitute for live two-account testing.

The project owner must provide:

1. The authoritative 25VA302 roll-ending-38 formula source.
2. Two dedicated confirmed accounts in separate tenants.
3. A successful Vercel device login, followed by `npx vercel whoami`.
4. Explicit deployment approval and the real production hostname.
5. Supabase Dashboard verification of plan, database/storage usage, bucket, migrations, email confirmation, and redirect URLs.

## 18. Limitations
- Free-tier Supabase projects pause after inactivity and do not guarantee 800 simultaneous users.
- Official numeric variant limits for roll ending `38` must be applied from the 25VA302 PDF.
- Per-isolate rate limiting in Edge Functions should be backed by a distributed store (e.g. Redis) at high campus scale.

## 19. Future Scope
- Resumable chunked uploads for large lab datasets.
- Full-text search and virus scanning webhook on upload.
- Distributed rate limiting & real-time collaborative notifications via Supabase Realtime.

## 20. AI Tools Declaration
This project was developed with assistance from Google Antigravity (AI coding assistant) for scaffolding React components, PostgreSQL migrations/RLS policies, Edge Function REST handlers, automated unit tests, and documentation. All cloud deployment, credential configuration, variant verification against the official 25VA302 PDF, live testing, and viva comprehension are verified and maintained by **Prakher Sarawat (`2500320100838`)**.
