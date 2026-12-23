# CampusDrive — PROJECT_STATUS.md

**Last Updated:** 2026-12-23  
**Student:** Prakher Sarawat (`2500320100838`, last two digits: `38`, Section `CSE25`)  
**Workspace:** `c:\Users\prakh\OneDrive\clod project`  
**Git Branch:** `main`

---

## Completed Phases
- [x] **Phase 1 — Project Inspection:** Full file tree, `package.json`, React Router, components, pages, contexts, services, SQL migrations, Edge Functions, `.env.example`, `.gitignore`, and Git history inspected. Existing working code preserved.
- [x] **Phase 2 — Browser Routes, Navigation & Responsive Check:** Opened and rendered `/`, `/login`, `/register`, and `/forgot-password`; clicked navigation links between them. At 390px mobile width, none of those pages had horizontal overflow. Verified unauthenticated `/dashboard` redirects to `/login`.
- [x] **Phase 3 — Code & Security Audit + Fixes Applied:**
  1. Fixed missing `actor_id` in `activity_logs` inserts inside `updateFileMetadata` and `revokeShareLink` ([`src/services/api.js`](src/services/api.js)).
  2. Added `guard_files_immutable_columns()` trigger preventing tampering with `files.tenant_id` / `files.owner_id`, and tightened `file_versions` / `share_links` INSERT RLS policies to verify `file_id` belongs to the same `tenant_id` ([`supabase/migrations/002_rls_and_storage.sql`](supabase/migrations/002_rls_and_storage.sql)).
  3. Hardened `commit_new_file` and `commit_file_version` RPCs to read authoritative uploaded file size from `storage.objects.metadata->>'size'` instead of trusting client-supplied `p_size_bytes` ([`supabase/migrations/003_rpc_functions.sql`](supabase/migrations/003_rpc_functions.sql)).
  4. Added `Max File Size (MB)` and `Description` fields plus `maxFileMb <= quotaMb` validation in [`src/pages/AdminDashboardPage.jsx`](src/pages/AdminDashboardPage.jsx).
- [x] **Phase 4 — Local Tests & Build Verified:**
  - `npm test` (Vitest): **PASS** — 4 test files, 20/20 passed, 0 failed (`2.31s`).
  - `npm run build` (Vite 6): **PASS** — 1,681 modules transformed; production build completed (`8.53s`).
- [x] **Phase 5 — Password Reset Flow Added:** Forgot-password recovery now redirects to `/reset-password`; the reset page validates password strength and calls `supabase.auth.updateUser({ password })`.
- [x] **Phase 6 — Restore Limit Enforced:** `restore_file_version` now checks `tenants.max_versions_per_file` before creating a restored version pointer.
- [x] **Phase 7 — Supabase Project Connected:** Configured the local ignored `.env` with the project's URL and public publishable key. Supabase project status showed Healthy on the Free plan.
- [x] **Phase 8 — Database Migrations Applied:** Applied migrations `001_initial_schema.sql`, `002_rls_and_storage.sql`, `003_rpc_functions.sql`, `004_atomic_share_access.sql`, and `005_service_role_share_permissions.sql` in the Supabase SQL Editor; each reported success.
- [x] **Phase 9 — Local Auth Redirects Configured:** Set Supabase Site URL to `http://localhost:5173` and allowlisted `http://localhost:5173/reset-password`.
- [x] **Phase 10 — Live Tenant Catalog Seeded:** Applied the existing `supabase/seed.sql` in the Supabase SQL Editor. Verified that all five tenants were created with `is_variant_verified=false`; the seed uses explicitly unverified demo limits (50 MB quota / 10 MB per file / 10 versions), not official variant limits.
- [x] **Phase 11 — Registration Workspace List Verified:** Opened `/register` in the browser and confirmed it loads the five live workspaces from Supabase.
- [x] **Phase 12 — Auth Form Error Handling:** Registration now displays workspace-list failures instead of silently swallowing them. Login, registration, password-recovery, and reset-page errors use accessible alerts. Verified these paths with intercepted negative responses; those checks did not create accounts or send recovery emails.
- [x] **Phase 13 — Registration Form Submitted:** Submitted the registration form and saw the email-confirmation screen. The confirmed account later visible in Supabase may predate that submission and its displayed profile name differs from the submitted test name, so creation of a new account and delivery of a confirmation email are not proven.
- [x] **Phase 14 — Health Edge Function Deployed & Verified:** Confirmed `supabase/functions/health/index.ts` already implemented the database-aware JSON health check and that the live 404 was because no functions were deployed. Deployed the existing handler through the authenticated Supabase Dashboard editor, reusing the shared CORS/JSON helper, and disabled JWT verification for the public endpoint to match `supabase/config.toml`. The Supabase CLI is not installed; Dashboard deployment access was available.
- [x] **Phase 15 — Live Health Checks:** Unauthenticated `GET /functions/v1/health` returned HTTP 200, `application/json`, `status=healthy`, and `backend.database=reachable`; POST returned JSON HTTP 405; OPTIONS preflight returned HTTP 200 with CORS headers. The landing page displayed “Healthy” and had no browser console or JavaScript errors.
- [x] **Phase 16 — API Edge Function Deployed:** Inspected the existing route handlers and reused `supabase/functions/_shared/cors.ts` and `crypto.ts`; no duplicate handlers were added. Deployed the existing `api` handler through the authenticated Supabase Dashboard editor and disabled gateway JWT verification to match `supabase/config.toml`. Private routes perform their own Supabase Auth verification and use an RLS-scoped client; the public share route validates hashed tokens.
- [x] **Phase 17 — Initial Live API Guard Checks:** `GET /api/health` returned HTTP 200 JSON; unauthenticated and malformed-bearer `GET /api/tenants` plus unauthenticated `POST /api/files` returned HTTP 401 JSON; OPTIONS returned HTTP 200 with CORS headers. A share request initially returned 404, but phase 19 diagnostics established that the handler was masking a database permission error; that response is not counted as a valid unknown-token test.
- [x] **Phase 18 — Live Auth Checks:** Supabase Dashboard shows the test account as confirmed. A real sign-in attempt returned HTTP 400 `Invalid login credentials` (invalid-credential error path verified; successful login not verified). A recovery request showed “Reset link sent,” which does not prove email delivery. Submitting the reset form without an active recovery session returned “Auth session missing!”; no password change was made.
- [x] **Phase 19 — Public Share Route Fixed & Verified:** Live logs showed `permission denied for table share_links` because `service_role` lacked table grants. Added and applied migration 005 with the least privileges needed for share lookup/audit insertion; updated the handler to distinguish database failures from unknown tokens and deployed it. A temporary no-download share returned HTTP 200/access_count 1, then HTTP 410 `SHARE_LIMIT_REACHED`; an unknown token returned 404. Removed and verified absence of the temporary share, file, version, and access-log rows.
- [x] **Phase 20 — Authentication Readiness Rechecked:** Reviewed the Supabase Auth client, auth-state listener, registration/login/recovery/reset pages, and protected-route guard. Supabase Dashboard confirms the existing account's email is confirmed. In a fresh app browser context, `/dashboard` redirected to `/login`. No dedicated test mailbox, usable password, or recovery email access is available in this session, so no new registration, successful login, email delivery, reset, logout, or authenticated cross-tab test was attempted.
- [x] **Phase 21 — Supabase Integration & Storage Error Audit:** Confirmed `.env` is present and ignored, then called the real `list_public_tenants` RPC without displaying credentials (HTTP 200; five workspaces). Live `/health` and `/api/health` both returned HTTP 200 JSON. Browser-rendered `/`, `/login`, `/register`, and `/forgot-password`; no console/page errors, and the 390px registration view had no horizontal overflow. Fixed storage cleanup errors that were previously ignored after a failed metadata commit or successful metadata deletion; added regression tests. Current automated suite is 22/22 and production build passes. TypeScript checking for Edge Functions was not run because neither `tsc` nor Deno is installed.
- [x] **Phase 22 — Final End-to-End Verification:** Re-ran `npm test` (23/23) and `npm run build` (1,681 modules), plus live checks: `/health` 200 with database `reachable`, `/api/health` 200, unauthenticated `GET /api/files` 401 JSON, CORS preflight 200, tenant catalog RPC 200/five workspaces, and random unknown share token 404 `SHARE_NOT_FOUND`. All four requested browser routes returned 200 on a stable sequential pass with no errors. One `useAuth` provider error occurred during an earlier rapid route sweep; it did not recur on stable route visits or reload and has no confirmed root cause. The max-access share test remains evidenced by the earlier live fixture (200 then 410); it was not recreated in this pass without an authenticated session. Reviewed auth, session, RLS, private bucket, share-token, and environment handling. Fixed logout's ignored Supabase error and added a regression test; logout success and authenticated flows remain unverified. Live upload/download/deletion and tenant-isolation tests remain blocked on a valid session. `.env` is ignored/untracked and no service/secret key variable is present in Vite env.
- [x] **Phase 23 — Security Review & Final Rerun:** Re-ran the full suite (23/23), production build, live health/database/API guard/CORS/unknown-token checks, and `git diff --check`. The security review found one HIGH and two MEDIUM access-control findings. The HIGH share-version binding finding is addressed in Phase 24; both MEDIUM findings remain open. Share expiry and authenticated file operations were not tested with live authenticated fixtures.
- [x] **Phase 24 — Highest-Severity Finding Remediated:** Added API validation that a requested share version belongs to the selected file and tenant, a resolver-side binding check before signing, and migration 006 with an RLS check and database trigger. Added three focused helper tests. Migration 006 was applied and the trigger/RLS condition were verified in Supabase; the updated API Edge Function was deployed through the authenticated Dashboard.
- [x] **Phase 25 — Final Verification Rerun:** `npm test` passed **26/26** across seven files; `npm run build` passed with 1,681 modules; `git diff --check` passed. Live health GET returned 200 JSON with the database reachable, POST returned 405, and OPTIONS returned 200. Live API health returned 200, unauthenticated `GET /api/files` returned 401 `UNAUTHORIZED`, CORS preflight returned 200, and an unknown share token returned 404 `SHARE_NOT_FOUND`. The Dashboard reported four invocations since the API deployment and no errors. Share-version mismatch behavior was not exercised with an authenticated fixture; successful auth/session/recovery and authenticated storage operations remain unverified.
- [x] **Phase 26 — Access-Control Hardening & Deployment:** Added and applied migration 007. Its storage DELETE policy restricts direct deletion to tenant admins, file owners, or uploaders cleaning up uncommitted objects; `assign_initial_tenant` now locks the profile row and rejects a missing profile. Supabase SQL verification confirmed the policy and function changes. Updated and deployed the API Edge Function so file deletion uses the user-authorized accounting RPC before service-role storage cleanup, returning `STORAGE_CLEANUP_FAILED` if object removal fails. Live checks after deployment: health 200/database reachable, API health 200, unauthenticated file request 401, CORS OPTIONS 200, and unknown share token 404. `npm test` passed 28/28; production build and `git diff --check` passed. Authenticated file operations remain untested without an owner-controlled confirmed account/session.

## Files Modified
- `src/App.jsx` — added `/reset-password`.
- `src/context/AuthContext.jsx` — added password update support and recovery redirect.
- `src/pages/RegisterPage.jsx` — surfaces tenant-list failures and ignores stale async results after unmount.
- `src/pages/LoginPage.jsx`, `src/pages/ForgotPasswordPage.jsx`, and `src/pages/ResetPasswordPage.jsx` — mark auth error messages as accessible alerts.
- `src/pages/ResetPasswordPage.jsx` — new real Supabase password-reset form.
- `supabase/migrations/003_rpc_functions.sql` — added version-limit enforcement to restore operations.
- `supabase/migrations/004_atomic_share_access.sql` — atomically claims share-link access under a row lock.
- `supabase/migrations/005_service_role_share_permissions.sql` — grants only the table privileges required by the server-side public share handler.
- `supabase/functions/api/index.ts` — logs share lookup DB errors without exposing internals; unknown tokens remain 404; verifies share-version file/tenant binding.
- `supabase/functions/_shared/shareVersion.ts` — shared share/version binding check.
- `supabase/migrations/006_share_version_binding.sql` — enforces matching file/version/tenant on share-link writes.
- `supabase/migrations/007_access_control_hardening.sql` — restricts direct storage deletion and serializes initial tenant assignment.
- `tests/shareVersion.test.js` — tests valid bindings and cross-file/cross-tenant rejection.
- `supabase/config.toml` — set `project_id` to the connected Supabase project reference and retained public health-function JWT configuration.
- `src/services/api.js` — propagate storage cleanup failures after upload rollback and route file deletion through the authenticated API.
- `supabase/functions/api/index.ts` — authorize file deletion via the user-scoped RPC before removing storage with the service client; report cleanup failures.
- `tests/apiStorage.test.js` — regression coverage for upload rollback cleanup, authenticated API deletion, missing sessions, and cleanup errors.
- `src/context/AuthContext.jsx` and `src/layouts/AppLayout.jsx` — propagate sign-out failures and show a failure toast instead of reporting success.
- `tests/authContext.test.js` — verifies failed sign-out does not clear local account state.
- `README.md` and `PROJECT_STATUS.md` — documented routes and truthful verification status.
- `docs/api-documentation.md` — documented deployed API URL, authorization model, routes, and live verification outcomes.
- `.env` — local-only Supabase URL/public publishable key; ignored by Git and not committed.

## Blocked / Pending Phases
- **Official quota configuration:** `BLOCKED` — the five seeded workspaces use flagged, unverified demo limits. Replace them with the official limits for roll ending `38` before treating quota values as authoritative; no official values were invented.
- **Live Auth flows:** `BLOCKED` — the existing account is confirmed, but its password is not available and no dedicated test mailbox is available to complete registration or recovery. Earlier login returned HTTP 400 `Invalid login credentials`; earlier reset submission without a recovery session returned `Auth session missing!`. No password was changed. Successful login, logout/revocation, authenticated refresh persistence, cross-tab behavior, registration email delivery, and recovery-email delivery are `BLOCKED` pending a dedicated inbox and user-operated email confirmation/recovery link.
- **Live Storage, quota enforcement, file CRUD/versioning, and tenant isolation:** `NOT TESTED` — no authenticated file-operation session or file data was used; quota values remain unverified placeholders.
- **Health Edge Function:** `PASS` — deployed and verified against live Supabase; see evidence below.
- **`api` Edge Function deployment and public/auth guard paths:** `PASS` — deployed; live health, CORS, invalid-auth rejection, unknown-share rejection, and atomic access-limit behavior returned the expected responses.
- **Public share access limit:** `PASS` — temporary fixture returned 200 on first access and 410 at the one-view limit on the second; fixture rows were removed and verified absent.
- **Authenticated API/file/share operations:** `NOT TESTED` — no valid user session is available to exercise tenant-scoped reads, uploads, downloads, deletes, versions, or share-link creation/revocation.
- **Personal Variant Limits (Roll ending `38`):** `BLOCKED` — exact numeric formula table from page (a) of the official 25VA302 PDF not supplied.
- **GitHub Push & Vercel Production Deployment:** `NOT TESTED` — not deployed.

## Verification Status Summary (Strict Truthful Tags)
| Area | Status | Evidence |
|---|---|---|
| Vitest unit suite | PASS | 28/28 passed across seven test files (`npm test`, 2026-12-23) |
| Vite production build | PASS | Built cleanly (`npm run build`) |
| Requested routes (`/`, `/login`, `/register`, `/forgot-password`) | PASS | Browser rendered each route; HTTP `200` |
| Navigation between requested pages | PASS | Clicked home → sign-in → forgot password → sign-in → registration |
| Responsive layout | PASS | At 390px, all four requested routes had no horizontal overflow |
| Form controls and failure handling | PASS | Required fields and password visibility checked; login/signup/recovery errors rendered from intercepted negative responses |
| Supabase client connectivity | PASS | Live `list_public_tenants` RPC returned HTTP 200 and five workspaces; no credential values logged |
| Final API health and database | PASS | `/health` returned 200/healthy with database `reachable`; `/api/health` returned 200 JSON |
| Final private-file auth guard | PASS | Unauthenticated `GET /api/files` returned HTTP 401 JSON with `UNAUTHORIZED` |
| Final CORS preflight | PASS | OPTIONS `/api/files` returned HTTP 200 with an allow-origin header |
| Final invalid share token | PASS | Random well-formed token returned HTTP 404 `SHARE_NOT_FOUND` |
| Supabase project and migrations | PASS | Dashboard showed Healthy; migrations 001–007 are applied; migrations 006 and 007 security conditions were verified |
| Tenant seed/catalog | PASS | Seed query succeeded; SQL Editor verified five tenants, all `is_variant_verified=false` |
| Registration workspace list | PASS | Browser showed all five tenant choices on `/register` |
| Protected route | PASS | Unauthenticated navigation to `/dashboard` redirected to `/login` |
| Local Auth redirect configuration | PASS | Site URL and reset-password redirect saved in Supabase |
| Dedicated test-account registration and confirmation delivery | BLOCKED | Requires a previously unused inbox controlled by the user; no account was created during this verification |
| Existing account confirmation status | PASS | Supabase Dashboard user details showed `Confirmed`; this does not establish the password or prove current app sign-in |
| Invalid login handling | PASS | Real login attempt returned HTTP 400 `Invalid login credentials` |
| Successful login | BLOCKED | No usable password was provided; never request the password in chat |
| Logout and server-side session invalidation | BLOCKED | Requires a successful real login first |
| Session persistence after refresh / across tabs | BLOCKED | Requires an authenticated session; no session was created |
| Password recovery request UI | PASS | Real request returned the app's “Reset link sent” response |
| Recovery email delivery | BLOCKED | No access to the account inbox; UI acknowledgement is not proof of delivery |
| Password reset submission | BLOCKED | Earlier attempt returned “Auth session missing!” because no recovery link/session was opened; no password was changed |
| Protected route without session | PASS | `/dashboard` redirected to `/login` |
| Protected route with authenticated session | BLOCKED | No successful login session is available |
| Registration, login, logout, refresh, and multi-tab flow in one real browser session | BLOCKED | Requires user-controlled test inbox and user opening the confirmation/recovery link in the same browser profile |
| Landing health endpoint | PASS | The original 404 was traced to no deployed function; after deployment, the live request returns HTTP 200 JSON |
| Health Edge Function deployment | PASS | Deployed existing `health` handler through Supabase Dashboard; public JWT verification disabled to match config |
| Live health JSON and database check | PASS | GET returned HTTP 200 JSON: `healthy`, database `reachable`; no credentials were sent |
| Health method/CORS handling | PASS | POST returned JSON 405; OPTIONS returned 200 with CORS headers |
| Landing health indicator | PASS | Browser displayed `Healthy`; no console or JavaScript errors |
| Live health/API health functions | PASS | `/health` and `/api/health` each returned HTTP 200 JSON in this audit |
| Browser route render and console | PASS | `/`, `/login`, `/register`, and `/forgot-password` rendered; no console or page errors |
| Rapid route-sweep provider error | UNVERIFIED | One `useAuth must be used inside AuthProvider` error was recorded during a rapid sweep; stable sequential route visits and reload did not reproduce it |
| Share expiration end-to-end | NOT TESTED | Expiry checks exist in the handler, but no authenticated short-lived share was created for a live expiration test |
| Share-link version binding database enforcement | PASS | Migration 006 is applied; live query confirmed the trigger and RLS insert condition |
| Deployed share resolver binding check | PASS | Updated API Edge Function deployed; deployed resolver checks version/file/tenant binding before signing |
| Live mismatched-version share rejection | NOT TESTED | Requires an authenticated fixture or a pre-existing mismatched share record; neither was used |
| Direct storage-object delete authorization policy | PASS | Migration 007 applied; live policy verification confirmed direct deletion is restricted to admins, owners, or eligible uncommitted-upload cleanup |
| Initial tenant assignment concurrency guard | PASS | Migration 007 applied; live function verification confirmed the profile row lock and missing-profile guard |
| Responsive registration view | PASS | At 390px viewport, document width matched viewport (no horizontal overflow) |
| API Edge Function deployment | PASS | Existing handler and shared helpers deployed through the Supabase Dashboard; gateway JWT verification disabled to match config |
| API liveness and database health | PASS | API health returned 200 JSON; dedicated health returned 200 JSON and database `reachable` |
| API auth rejection and CORS | PASS | No-token/malformed-token tenant reads and unauthenticated file POST returned 401 JSON; OPTIONS returned 200 with CORS headers |
| Service-role share table grants | PASS | Live permission query confirmed required `SELECT` grants on share/file/version tables and `INSERT` on activity logs |
| Public share lookup and atomic limit | PASS | Test fixture returned 200/count 1, then 410 `SHARE_LIMIT_REACHED`; unknown token returned 404 |
| Final share-limit rerun | NOT TESTED | Earlier live verification passed and fixture was cleaned; no authenticated session to recreate a share fixture in this pass |
| Synthetic share fixture cleanup | PASS | Follow-up SQL confirmed zero test share, file, version, and access-log rows |
| Authenticated file/version/share operations | NOT TESTED | Requires valid user login; no upload, mutation, or cross-tenant test was attempted |
| Storage cleanup failure reporting | PASS | Two unit tests verify failed upload rollback and failed deletion cleanup surface `STORAGE_CLEANUP_FAILED` |
| Logout failure reporting | PASS | Regression test verifies Supabase sign-out errors propagate without clearing local auth state |
| Environment secret hygiene | PASS | `.env` is ignored/untracked; required public env names are present; no Vite service/secret variable was found; no values were printed |
| Edge Function TypeScript type-check | NOT TESTED | Neither local `tsc` nor Deno is installed; Vite build does not compile Supabase Edge Function sources |
| Overall release readiness | BLOCKED | Code findings are remediated; successful auth/session/recovery, authenticated file/tenant-isolation flows, live share-expiry/mismatch tests, and official quota values remain unverified |
| Storage quota and tenant isolation | NOT TESTED | Requires authenticated users and file data; seeded quota values remain unverified placeholders |
| Session persistence | BLOCKED | Supabase client is configured with `persistSession: true`, but no authenticated test session was created |
| Official tenant quota values | BLOCKED | Seeded values are explicitly unverified demo placeholders pending official roll-38 limits |
| Vercel deployment | NOT TESTED | Not yet deployed |

## Errors Found / Resolved
- **Share-link version binding — RESOLVED AND DEPLOYED (HIGH):** API creation and public resolution verify file/version/tenant binding; migration 006 adds a database trigger and RLS check. Migration 006 is applied and verified live, and the API Edge Function was redeployed. A live mismatch-rejection fixture was not exercised because no authenticated session was available.
- **Storage-object deletion authorization — RESOLVED:** Migration 007 replaces the broad tenant-member delete rule with admin/owner/uncommitted-upload checks. The deployed API uses the user-scoped deletion RPC to authorize metadata/accounting deletion before service-role storage cleanup. Migration and function changes were verified in Supabase; an authenticated live delete remains untested.
- **Initial tenant assignment race — RESOLVED:** Migration 007 locks the caller's profile row before checking membership count and returns an explicit error if the profile is missing. The migration and live function definition were verified; concurrent live requests were not load-tested.
- **Supabase sign-out errors were ignored — RESOLVED:** `AuthContext.signOut` now propagates errors before clearing local profile/membership state; the layout displays a failure toast instead of a success message. Added regression coverage.
- **Storage cleanup failures were silently ignored — RESOLVED AND DEPLOYED:** Upload rollback and authenticated API file deletion surface `STORAGE_CLEANUP_FAILED` if Supabase Storage cannot remove affected objects. Four focused storage regression tests pass; API Edge Function update deployed.
- **Transient browser provider error — UNVERIFIED:** One `useAuth must be used inside AuthProvider` error occurred during a rapid route sweep. It did not recur during stable route visits or reload; no code change was made without reproduction.
- **Health endpoint HTTP 404 — RESOLVED:** No Edge Function was deployed at the endpoint. Deployed the existing `health` handler; live GET now returns 200 JSON and reports the database reachable.
- **API endpoint unavailable — RESOLVED:** The existing API handler had not been deployed. Deployed it with its existing shared helpers; live health, CORS, custom auth rejection, and invalid-share paths now return expected JSON responses.
- **Share lookup permission error masked as 404 — RESOLVED:** Server-side logs exposed SQLSTATE `42501` (`permission denied for table share_links`). Applied migration 005 grants and verified valid share access, max-access rejection, and genuine unknown-token 404 behavior.
- **Public share lookup HTTP 500 — RESOLVED:** The server role bypassed RLS but lacked SQL table privileges. Applied migration 005 with narrowly scoped grants; verified successful share retrieval and atomic access-limit rejection.
- **Login HTTP 400 `Invalid login credentials` — BLOCKED:** Account is confirmed, but a valid password has not been established. No auth bypass was used.
- **Reset form `Auth session missing!` — BLOCKED:** The reset request did not establish a recovery session, so no password update occurred. The user must open the newest recovery email link in the same browser profile at `http://localhost:5173`; do not share the link or token.
- **Authenticated API/file operations — NOT TESTED:** A valid user session is needed before attempting tenant-scoped reads or mutations.

## Next Steps
1. Provide a previously unused test email inbox that you control and open its Supabase confirmation email in the same browser profile at `http://localhost:5173`. Do not send a password or email link/token in chat.
2. To complete recovery, request a reset email and open its link yourself in that browser profile; then verify reset-session behavior, successful login, logout/revocation, refresh persistence, and multi-tab behavior without exposing the password or token.
3. Provide exact variant quota/file-size/version limits from the official 25VA302 PDF for roll ending `38`; then update the five seeded tenant rows and set `is_variant_verified=true`.
4. Deploy to Vercel only when ready and execute all scenarios in `docs/testing.md`.

## Deployment Audit — 2026-12-23

### Authentication and recovery
- **Code:** Registration, email-confirmation UI, password login, logout, persistent Supabase browser session, recovery email request, and recovery password update are implemented in the existing project.
- **Client evidence:** `persistSession: true`, `autoRefreshToken: true`, and `detectSessionInUrl: true` are configured in `src/lib/supabase.js`.
- **Recovery redirect:** `sendPasswordReset()` uses `${window.location.origin}/reset-password`, and `/reset-password` is registered in `src/App.jsx`.
- **Local browser evidence:** `/login`, `/register`, `/forgot-password`, `/reset-password`, and `/dashboard` were rendered sequentially. `/dashboard` redirected to `/login` without a session.
- **Live authentication:** NOT VERIFIED. A successful registration, confirmation delivery/opening, login, logout, refresh, or cross-tab session is not claimed without a user-controlled test inbox and usable credentials.
- **Live recovery:** NOT VERIFIED. The UI acknowledgement is not proof of email delivery; a password can only be changed after Supabase establishes a recovery session and the user opens the link in the same browser profile.

### File operations
- **Upload:** `uploadNewFile` and `uploadFileVersion` upload private objects, then enforce quota and metadata through PostgreSQL RPCs; rollback cleanup is implemented.
- **Download:** Signed URLs expire after 120 seconds and the bucket remains private.
- **Delete:** The deployed API authorizes with `delete_file_with_accounting` before service-role storage cleanup.
- **Authorization:** Migration 007 restricts direct storage deletion and migration 006 binds share versions to file/tenant.
- **Live authenticated evidence:** NOT VERIFIED. No live upload, download, delete, private-object denial, quota-exceeded, or cleanup fixture was executed without an authenticated session.

### Quotas and limits
| Value | Application evidence | External/source status | Required status |
|---|---|---|---|
| Seeded tenant quota | 50 MB = 52,428,800 bytes per seeded tenant | Explicitly unverified placeholder in `supabase/seed.sql` | Blocked: replace from official roll-38 formula |
| Seeded max file | 10 MB = 10,485,760 bytes | Explicitly unverified placeholder in `supabase/seed.sql` | Blocked: replace from official roll-38 formula |
| Seeded versions/file | 10 | Explicitly unverified placeholder in `supabase/seed.sql` | Blocked: replace from official roll-38 formula |
| Signed download URL | 120 seconds | Implementation constant and deployment documentation | Verified application value |
| Default share expiry | 24 hours | `variantConfig.js` default; UI also offers 1/6/24/72/168/720 hours | Verified application default; variant not official |
| Maximum share accesses UI | `1000` maximum | `src/components/ShareModal.jsx` input limit | Verified application UI limit |
| Activity-log/list limit | 100 rows | Implementation in `api.js` and `ActivityLogsPage.jsx` | Verified application value |
| Supabase Free plan storage | 1 GB file storage | Official Supabase pricing page | Confirmed official plan limit; actual project plan requires Dashboard confirmation |
| Supabase Free plan database | 500 MB | Official Supabase pricing page | Confirmed official plan limit; actual project plan requires Dashboard confirmation |
| Supabase Free plan egress | 5 GB | Official Supabase pricing page | Confirmed official plan limit; actual project plan requires Dashboard confirmation |
| Supabase Free plan monthly active users | 50,000 | Official Supabase pricing page | Confirmed official plan limit; actual project plan requires Dashboard confirmation |
| Supabase project pause | Free projects paused after 1 week of inactivity | Official Supabase pricing page | Dashboard/project-activity confirmation required |

Sources: [Supabase pricing](https://supabase.com/pricing), [Supabase redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls), [Supabase resumable uploads](https://supabase.com/docs/guides/storage/uploads/resumable-uploads). The actual organization/project plan is not confirmed solely from public documentation.

### Deployment configuration
- `.env` is present locally and ignored by Git. It contains the project URL and public publishable key. No service-role key is present in Vite variables.
- Vite production build passes.
- `vercel.json` rewrites SPA routes and now adds baseline security headers.
- No Vercel production URL or production Supabase redirect allowlist exists in this workspace. Vercel deployment is blocked until the URL is known.
- Required production manual actions:
  1. Deploy or confirm the Vercel project and obtain the exact HTTPS URL.
  2. In Supabase Auth URL Configuration, set the production Site URL and allow `https://<production-host>/reset-password`, `https://<production-host>/`, and `https://<production-host>/**` as appropriate.
  3. In Vercel, set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and the verified personal-variant variables.
  4. Confirm the project is on the intended plan and record Dashboard usage/limits.
  5. Run migrations 001–007 and seed only after official variant values are supplied.
  6. Confirm the private `campusdrive-files` bucket and Storage policies in the Dashboard.
  7. Use one dedicated confirmed test account to complete registration, login, logout, refresh, recovery, and file operations.

**Overall release readiness:** BLOCKED. No live success is inferred from code or unit tests.

## Owner-Dependent Verification — 2026-12-23

### Password recovery
- The recovery implementation was inspected and the reset page now explicitly checks for an active Supabase recovery session.
- Live email delivery and password replacement remain BLOCKED until the project owner opens a real recovery email in the dedicated browser profile.
- The owner must perform the link opening and password entry; no password, link, or token will be requested or stored in this project or chat.

### Authenticated file operations
- Upload, signed download, delete, private bucket, Storage policy, rollback, and cross-tenant test fixtures are not executed without two real confirmed test accounts.
- The project owner must create two dedicated test accounts and complete the live browser/API test sequence.

### Official quota formulas
- Workspace search found no official 25VA302 PDF or formula table; only explicit placeholder values are present.
- The roll-ending-38 formula, source, units, and verification evidence are missing.
- Quota values and `is_variant_verified` remain unchanged and the flag remains `false`.

### Vercel
- Vercel CLI is installed.
- `npx vercel whoami` currently reports **Logged out**.
- A device authorization page was opened, but no authenticated CLI session or deployment URL was verified.
- Vercel deployment remains BLOCKED pending successful CLI login, project selection/approval, environment variables, and a confirmed production hostname.

### Required owner actions
1. Attach or place the official 25VA302 PDF/formula table for roll ending 38 in the workspace.
2. Create two dedicated test accounts and perform confirmation/recovery link handling without sharing passwords or tokens.
3. Run `npx vercel login`, authorize the CLI, confirm `npx vercel whoami`, then approve project linking/deployment.
4. After deployment, record and provide the real HTTPS hostname; do not infer it from a template or preview URL.
5. Add that hostname to Supabase Auth Site URL and allowed redirect URLs, then test confirmation and recovery in production.

## Final Manual-Evidence Check — 2026-12-23

| Feature | Status | Actual evidence | Remaining action |
|---|---|---|---|
| Official 25VA302 formula source | BLOCKED | Workspace scan found no PDF, DOC/DOCX, or formula text | Place the official source document in the workspace |
| Roll-ending-38 formula | BLOCKED | No authoritative formula source | Inspect and verify formula before editing quotas |
| Dedicated test accounts | BLOCKED | No account credentials or test sessions were created | Project owner prepares two dedicated accounts |
| Email confirmation | BLOCKED | No account inbox or confirmation action is available | Owner confirms in the same browser profile |
| Password recovery | BLOCKED | Reset UI and session guard exist; no live email/link/session evidence | Owner requests and opens a real recovery link |
| Updated password login | BLOCKED | No live authenticated session | Owner performs login after an evidenced reset |
| Authenticated upload/download/delete | BLOCKED | Unit cleanup tests pass; live operations have no session evidence | Execute with dedicated test accounts |
| Cross-tenant authorization | BLOCKED | RLS and migrations exist; no two-account fixture tested | Test one account against the other tenant |
| Vercel CLI authentication | FAIL | `npx vercel whoami` returned `Logged out` | Complete `npx vercel login` and confirm login |
| Vercel project linking | BLOCKED | CLI is not authenticated | Wait for CLI verification and owner approval |
| Vercel deployment | BLOCKED | No account, project, or deployment URL verified | Deploy only after owner approval |
| Production redirect URLs | BLOCKED | No real Vercel hostname exists | Configure Supabase after genuine deployment |
| Supabase plan/usage | UNVERIFIED | Public platform limits are documented; Dashboard values were not inspected | Owner verifies project plan and usage |
| Production build | PASS | `npm run build` passed with 1,681 modules | — |
| Automated tests | PASS | `npm test` passed 28/28 across seven test files | — |
| Git diff check | PASS | `git diff --check` passed | — |

**Overall readiness:** BLOCKED. The owner response claimed an official source and completed Vercel authorization, but neither claim had verifiable workspace/CLI evidence at this point.

## Automated security audit — 2026-12-23

- PASS: migration 002 RLS enables tenant-member checks across files, versions, shares, usage, and private Storage paths.
- PASS: migration 006 prevents share links from binding a version from another file or tenant.
- PASS: migration 007 removes direct tenant-wide Storage deletion and replaces it with owner/admin/uncommitted-upload authorization.
- PASS: policy regression tests cover migration 006 binding and migration 007 broad-policy removal.
- BLOCKED: live authorization still requires two owner-controlled confirmed accounts; policy tests do not simulate real Supabase JWT/RLS sessions.
- FAIL: Vercel CLI is available but `npx vercel whoami` returns `Logged out`.
- BLOCKED: Vercel deployment and production redirects remain unavailable until login and an explicit deployment approval.
- BLOCKED: no authoritative roll-ending-38 PDF/formula source exists in the workspace.

## Owner Evidence Recheck — 2026-12-23

| Requirement | Status | Evidence | Remaining action |
|---|---|---|---|
| Vercel CLI login | FAIL | `npx vercel whoami` returned `Logged out` | Run `npx vercel login`; verify `npx vercel whoami` |
| Vercel deployment approval | BLOCKED | Approval was not converted into a verifiable CLI session | Complete login, confirm project/account, then approve deployment |
| Official 25VA302 source | BLOCKED | No PDF/formula file exists; the owner response was not an authoritative source | Attach/place the official PDF or table |
| Live cross-tenant tests | BLOCKED | Policy tests pass; no two real accounts | Owner creates and confirms two dedicated accounts |
| Authenticated file operations | BLOCKED | No live authenticated session | Execute test-file upload/download/delete |
| Supabase Dashboard | UNVERIFIED | Dashboard usage not inspected | Owner completes Dashboard checklist |
| Production redirects | BLOCKED | No genuine production hostname | Configure after deployment |
| Automated suite | PASS | 34/34 tests across eight files | — |
| Production build | PASS | 1,681 modules transformed | — |
| Git diff check | PASS | Passed | — |

## Security and Owner-Action Audit — 2026-12-23

### Security code status
- PASS: RLS is enabled for profiles, tenants, memberships, usage, files, versions, shares, and audit logs.
- PASS: file and Storage operations are scoped by `is_tenant_member(tenant_id)`.
- PASS: migration 007 replaces direct tenant-wide Storage deletion with owner/admin/uncommitted-upload authorization.
- PASS: migration 006 binds share versions to the same file and tenant.
- PASS: added 4 cross-tenant policy regression tests.
- BLOCKED: live cross-tenant authorization with two real accounts is not possible without dedicated confirmed test users.

The live test accounts must belong to different tenants. Never use real user files or production data.

### Owner-only manual requirements
1. Place the authoritative 25VA302 roll-ending-38 formula PDF or table in the workspace.
2. Prepare two dedicated confirmed test accounts in two separate tenants.
3. Complete email confirmation and password recovery in the same browser profile. Do not send passwords or links in chat.
4. Run `npx vercel login`, then verify `npx vercel whoami` before linking or deploying.
5. Approve Vercel project linking/deployment. No hostname will be inferred or fabricated.
6. Verify Supabase project plan, database usage, Storage usage, private bucket, migrations, email settings, and redirect URLs in the Dashboard.
7. After a genuine Vercel deployment, configure and verify the real production hostname as the Auth Site URL and allowed redirect.

### Live testing sequence for the project owner
1. Confirm account A and account B without sharing credentials.
2. Sign in to account A, upload a disposable test file, download it, and delete it.
3. Repeat cleanup and use account B to attempt reads and signed/download operations against account A's private object IDs.
4. Confirm every cross-tenant request is denied.
5. Request and open a recovery link for a dedicated account, update the password, sign out, and prove the new password signs in successfully.
6. Record HTTP status, response code, redirect behavior, and no-data/error evidence. Do not publish secrets or tokens.

### Final status
- Original 28 tests: PASS, preserved.
- Added cross-tenant policy tests: PASS, 4/4.
- Full suite: PASS, 32/32 across eight test files.
- Production build: PASS.
- Git diff check: PASS.
- Readiness: BLOCKED until external live evidence and official quota evidence exist.
