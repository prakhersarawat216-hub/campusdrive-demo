# CampusDrive — 2–3 Minute Demo Video Script

**Presenter:** Prakher Sarawat (`2500320100838`, `CSE25`)  
**Target Duration:** ~2 minutes 45 seconds

| Time | Screen / Feature | What to Say & Show |
|---|---|---|
| `0:00–0:15` | **Landing Page** (`/`) | Introduce CampusDrive, Problem Statement 3, ABES Engineering College, and the zero-cost stack (Vercel + Supabase). Point out the live API Health pill. |
| `0:15–0:30` | **Login** (`/login`) | Sign in as a **CSE Department** member using real Supabase Auth (mention JWT session persistence). Toggle dark/light mode briefly. |
| `0:30–0:45` | **Tenant Dashboard** (`/dashboard`) | Show the authorized workspace badge, summary cards (Files, Storage Used, Versions, Share Links), and recent activity feed. |
| `0:45–1:05` | **File Upload** (`/upload`) | Upload a sample PDF. Mention client pre-check + atomic server-side PostgreSQL `SELECT ... FOR UPDATE` quota lock and private bucket path `{tenant_id}/{file_id}/v1_...`. |
| `1:05–1:20` | **Storage Usage** (`/storage`) | Show the updated quota bar, remaining bytes, max single file size, and category breakdown. |
| `1:20–1:35` | **File Download** (`/files/:id`) | Click **Download Latest** to show the short-lived signed URL (valid 120s) — emphasize the bucket is **never public**. |
| `1:35–1:55` | **Version History** (`/files/:id` → Versions) | Upload v2 with a change note. Show v1 is preserved, download v1, and optionally demonstrate restoring v1 as v3. |
| `1:55–2:15` | **Expiring Share Link** (Share modal + `/share/:token`) | Generate a 1-hour share link. Explain only the SHA-256 hash is stored in Postgres. Open `/share/:token` in an incognito tab to download, then revoke it and refresh to show HTTP `410` blocked! |
| `2:15–2:35` | **Tenant Isolation** | Log in as a second user in **Coding Club** (Tenant B) in another browser/incognito window. Show CSE Department's files are completely invisible — and attempting Tenant A's file URL is blocked by PostgreSQL RLS. |
| `2:35–2:50` | **Health Endpoint** (`GET /health`) | Open the deployed `/functions/v1/health` URL in browser/Postman showing HTTP `200`, `status: "healthy"`, `service: "CampusDrive"`, ISO timestamp, and zero leaked secrets. |
