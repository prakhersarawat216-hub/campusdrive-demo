# CampusDrive — REST API Documentation

Base URL:
`https://piyqwdnjebezzqvmimxn.supabase.co/functions/v1`

The `health` and `api` Edge Functions are deployed. The `api` gateway's legacy JWT check is disabled so its public share route can be reached; all private routes validate the Supabase access token inside the function with `auth.getUser()` and use a user-scoped Supabase client so database RLS remains authoritative.

## Health Check (Public)

### `GET /health`
Returns service health and PostgreSQL reachability without exposing secrets.

```json
{
  "status": "healthy",
  "service": "CampusDrive",
  "version": "1.0.0",
  "timestamp": "2026-12-23T04:15:00.000Z",
  "backend": {
    "api": "operational",
    "database": "reachable"
  }
}
```

## REST API Endpoints (under `/api`)

All endpoints except `/api/health` and `/api/share/:token` require the user's Supabase access token:
`Authorization: Bearer <supabase_access_jwt>`

Do not use the anon/publishable key as a user access token. The public share route accepts only a `cd_` token and checks its SHA-256 hash, expiry, revocation, and access limit before creating a short-lived signed URL.

| Method | Path | Auth | Description | Status Codes |
|---|---|---|---|---|
| `GET` | `/api/health` | Public | API liveness alias | `200` |
| `GET` | `/api/tenants` | JWT | List tenants authorized for caller | `200`, `401` |
| `GET` | `/api/storage/usage?tenant_id=` | JWT | Tenant quota, used, remaining, % | `200`, `400`, `401`, `403` |
| `GET` | `/api/files?tenant_id=&category=&search=` | JWT | List files in authorized tenant | `200`, `400`, `401`, `500` |
| `POST` | `/api/files` | JWT | Multipart upload + atomic quota check | `201`, `400`, `401`, `403`, `413` |
| `GET` | `/api/files/:id` | JWT | File metadata + signed download URL | `200`, `401`, `404` |
| `PATCH` | `/api/files/:id` | JWT | Rename / update category or description | `200`, `401`, `403` |
| `DELETE` | `/api/files/:id` | JWT | Delete file, all versions & reclaim quota | `200`, `401`, `403`, `404` |
| `GET` | `/api/files/:id/versions` | JWT | List immutable version history | `200`, `401`, `403` |
| `POST` | `/api/files/:id/versions` | JWT | Upload new version without overwriting | `201`, `400`, `401`, `403`, `413` |
| `POST` | `/api/files/:id/versions/:versionId/restore` | JWT | Restore older version as new revision | `200`, `401`, `403` |
| `POST` | `/api/files/:id/share` | JWT | Create CSPRNG expiring share link (returns raw token once) | `201`, `401`, `403`, `404` |
| `DELETE` | `/api/share/:id` | JWT | Immediately revoke a share link | `200`, `401`, `403` |
| `GET` | `/api/share/:token` | Public | Hash token, check expiry/revocation/limit, return signed URL | `200`, `404`, `410`, `429` |

`POST /api/files` and `POST /api/files/:id/versions` accept `multipart/form-data` with a `file` field. New uploads are committed through the quota-enforcing database RPCs; callers cannot authorize access by supplying a tenant ID alone.

File deletion first invokes the user-scoped `delete_file_with_accounting` RPC, which enforces file authorization and removes metadata/accounting rows. The Edge Function then removes the returned storage paths with its service-role client. If object cleanup fails after the database transaction, the API returns `500 STORAGE_CLEANUP_FAILED`; the response explicitly indicates that metadata was already deleted. Direct authenticated Storage deletion is separately restricted by migration 007.

## Live verification

Verified against the deployed project on 2026-12-23:

Migration `004_atomic_share_access.sql` implements the row-locked access-limit claim, and `005_service_role_share_permissions.sql` grants the server-only `service_role` the minimum table privileges needed by the public share route. Bypassing RLS did not automatically grant SQL table privileges. The original handler masked this database permission error as `404`; improved server-side logging exposed it as `500 DB_ERROR`, after which the grant was applied. Database lookup errors now return generic `500 DB_ERROR`; raw tokens are not logged.

| Request | Result |
|---|---|
| `GET /functions/v1/api/health` | `200`, valid JSON, API operational |
| `GET /functions/v1/api/tenants` without authorization | `401`, JSON `UNAUTHORIZED` |
| `GET /functions/v1/api/tenants` with malformed bearer token | `401`, JSON `UNAUTHORIZED` |
| `POST /functions/v1/api/files` without authorization | `401`, JSON `UNAUTHORIZED`; upload was not attempted |
| `GET /functions/v1/api/share/<well-formed-unknown-token>` | `404`, JSON `SHARE_NOT_FOUND` |
| First `GET` of a temporary no-download fixture share with `max_accesses=1` | `200`, JSON, `access_count=1` |
| Second `GET` of that same fixture share | `410`, JSON `SHARE_LIMIT_REACHED` |
| `OPTIONS /functions/v1/api/tenants` | `200`, CORS headers present |
| `GET /functions/v1/health` | `200`, database reachable |

The temporary share fixture, file, version, and access log were deleted after testing; follow-up SQL confirmed zero fixture rows. Authenticated tenant/file/version/share mutations were not exercised because a valid user session has not yet been established.

After applying migration 007 and deploying the API cleanup change, these checks were repeated:

| Request / change | Result |
|---|---|
| `GET /functions/v1/health` | `200`, healthy JSON, database reachable |
| `GET /functions/v1/api/health` | `200`, healthy JSON |
| Unauthenticated `GET /functions/v1/api/files` | `401`, JSON `UNAUTHORIZED` |
| `OPTIONS /functions/v1/api/tenants` | `200`, preflight accepted |
| `GET /functions/v1/api/share/<well-formed-unknown-token>` | `404`, JSON `SHARE_NOT_FOUND` |
| Migration 007 storage-delete policy and initial-tenant function | Applied; Dashboard SQL verification confirmed the owner/admin/uncommitted-upload rule, profile-row lock, and missing-profile guard |
| API Edge Function file deletion cleanup | Deployed; requires a real authenticated session for end-to-end storage deletion verification |

## Deployment verification — 2026-12-23

The local Vite app rendered `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, and `/dashboard`. The unauthenticated `/dashboard` route redirected to `/login`. The browser reached the reset route and showed the recovery-only form, but no recovery token or session was available.

| Area | Evidence |
|---|---|
| Registration | Page/UI and live tenant catalog are implemented; no new account or confirmation-email delivery was verified |
| Login/logout | Invalid-login handling was observed; successful login/session/logout were not |
| Session persistence | Client configuration has persistence, refresh, and URL session detection; live authenticated refresh/cross-tab behavior was not exercised |
| Password recovery | Recovery request and reset UI exist; no email delivery or password change is claimed |
| Authenticated upload/download/delete | NOT TESTED without a real authenticated session |
| Private storage authorization | Migration and RPC policy checks are applied; live authenticated object access is NOT TESTED |
| Storage cleanup | Automated cleanup rollback/error tests pass; live cleanup requires an authenticated fixture |
| Production redirect URLs | Localhost configuration exists in the project record; production URL allowlist is pending Vercel deployment |

## Owner-dependent blockers — 2026-12-23

- The official 25VA302 PDF/formula table for roll ending 38 was not supplied or found in the workspace. No quota formula or variant value was invented.
- Live recovery and authenticated file tests require owner-controlled dedicated accounts. Passwords and recovery links must not be sent in chat or committed to the repository.
- Vercel CLI login is not authenticated (`npx vercel whoami` reports Logged out), and no production deployment URL was created or claimed.

The public project health and API health endpoints remained live. The no-authorization file request returned 401, and the unknown share request returned 404. These guards do not establish authenticated file CRUD or quota enforcement.

## Final manual evidence status — 2026-12-23

| Check | Status |
|---|---|
| Official quota formula | BLOCKED — no source file or formula exists in the workspace |
| Quota seeding and variant verification | BLOCKED — no verified official values |
| Password recovery | BLOCKED — live email/session evidence unavailable |
| Authenticated file operations | BLOCKED — no dedicated authenticated fixture |
| Cross-tenant authorization | BLOCKED — no two-account live test |
| Vercel CLI | FAIL — `npx vercel whoami` returned Logged out |
| Vercel deployment | BLOCKED — no authenticated CLI or deployment URL |
| Production auth redirect URLs | BLOCKED — no real production hostname |
| Supabase Dashboard plan/usage | UNVERIFIED — Dashboard inspection requires owner access |

## Automated security audit — 2026-12-23

The suite includes policy checks for tenant-member file access, private Storage access, restricted Storage deletion, share-version binding, and initial-tenant assignment. These checks preserve tenant isolation configuration but do not replace live JWT/RLS testing with two real accounts.

## Final owner-evidence recheck — 2026-12-23

| Requirement | Status | Actual evidence |
|---|---|---|
| Vercel CLI | FAIL | `npx vercel whoami` returned Logged out |
| Vercel deployment | BLOCKED | No verified CLI account or hostname |
| Official quota source | BLOCKED | No authoritative PDF/formula supplied or found |
| Roll-ending-38 formula | BLOCKED | No verified formula |
| Live account/recovery/file tests | BLOCKED | No two dedicated confirmed accounts |
| Supabase Dashboard | UNVERIFIED | Owner access required |

## Security regression and owner live-test checklist — 2026-12-23

### Automated security evidence

- 4 cross-tenant policy regression tests verify that file, Storage, delete, and initial-tenant policies preserve tenant/member constraints.
- These tests inspect migration policy definitions; they do not prove live JWT, RLS, or Storage behavior.

### Owner live-test checklist

1. Create account A and account B in separate tenants.
2. Confirm both accounts through Supabase email verification.
3. Use account A to upload, sign a download URL for, and delete a disposable test file.
4. Use account B to attempt metadata, signed URL, version, and object access against account A's tenant/file.
5. Require HTTP 401/403/404-denial results with no cross-tenant data disclosure.
6. Request a password reset for a dedicated account, open the newest link in the same browser profile, update the password, sign out, and sign in again with the updated password.
7. Record only timestamps/status/codes, never passwords, raw confirmation links, recovery tokens, or session JWTs.

### Vercel owner checklist

1. Run `npx vercel login`.
2. Verify `npx vercel whoami`.
3. Approve project linking and deployment.
4. Record only the genuine production hostname returned by Vercel.
5. Set production Supabase redirect URLs only after that hostname is known.
