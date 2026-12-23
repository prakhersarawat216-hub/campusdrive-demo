# CampusDrive — Database Design

SQL migrations are located in [`supabase/migrations/`](../supabase/migrations/):
- `001_initial_schema.sql` — Tables, constraints, indexes, triggers
- `002_rls_and_storage.sql` — Helper functions, Row Level Security policies, private Storage bucket policies
- `003_rpc_functions.sql` — Atomic quota, versioning, restore, delete, onboarding, and member RPCs
- `supabase/seed.sql` — 5 starter ABES tenants (with placeholder limits clearly marked `is_variant_verified = false`)

## Entity Overview

| Table | Purpose | Tenant Isolation |
|---|---|---|
| `profiles` | Extends `auth.users` with `full_name`, `roll_number`, `section`, `is_super_admin` | Self or same-tenant read; `is_super_admin` cannot be self-escalated |
| `tenants` | Departments & student clubs + quota/max-size/MIME/version limits | `is_tenant_member(id)` (public safe list via RPC `list_public_tenants`) |
| `tenant_members` | Maps `user_id` ↔ `tenant_id` with role (`tenant_admin` / `member`) | Read by same tenant; mutated only by Tenant Admin / Super Admin |
| `storage_usage` | Authoritative `used_bytes`, `file_count`, `version_count` per tenant | Read-only for members; mutated only via row-locked RPCs |
| `files` | File metadata ONLY (no binary bytes) | `is_tenant_member(tenant_id)` |
| `file_versions` | Immutable revision history (`version_number`, `storage_path`, `reuses_storage`) | `is_tenant_member(tenant_id)` |
| `share_links` | Expiring links storing **SHA-256 `token_hash`** (never raw token) | `is_tenant_member(tenant_id)` |
| `activity_logs` | Append-only audit log of actions | `is_tenant_member(tenant_id)` |

## Atomic Quota & Accounting Guarantees

1. **`commit_new_file`**: Locks `storage_usage` row via `FOR UPDATE`, validates `max_file_size_bytes`, `allowed_mime_types`, and `used_bytes + p_size_bytes <= storage_quota_bytes`, inserts `files` + `file_versions` (v1), increments `storage_usage`, and logs `file.uploaded`.
2. **`commit_file_version`**: Preserves all earlier versions, enforces `max_versions_per_file` and quota under row lock, increments `total_size_bytes` and `storage_usage`.
3. **`restore_file_version`**: Creates a new version pointer with `reuses_storage = true` so history remains linear and bytes are **never** double-counted.
4. **`delete_file_with_accounting`**: Sums only `reuses_storage = false` bytes, deletes metadata, decrements `storage_usage` accurately (clamped `>= 0`), and returns unique `storage_paths` to delete from Supabase Storage.
5. **`assign_initial_tenant`**: Strictly checks `COUNT(*) = 0` in `tenant_members` so users cannot self-switch tenants after initial onboarding.
