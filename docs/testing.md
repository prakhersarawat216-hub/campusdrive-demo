# CampusDrive — Test Plan & Verification Status

> **Truthfulness Policy:** Tests are ONLY marked **PASS** when actually executed in this workspace. Live Supabase/Vercel end-to-end scenarios require connecting your free-tier Supabase project and remain **PENDING LIVE ENV** until run.

| # | Scenario | Type | Status |
|---|---|---|---|
| 1 | User registration | Manual (live Supabase) | PENDING LIVE ENV |
| 2 | User login | Manual (live Supabase) | PENDING LIVE ENV |
| 3 | Invalid login rejection | Manual + unit validator | Automated validator ready; live login PENDING LIVE ENV |
| 4 | File upload (valid PDF/image) | Automated unit + Manual live | Unit: run via `npm test`; live PENDING LIVE ENV |
| 5 | File download (signed URL) | Manual (live Supabase) | PENDING LIVE ENV |
| 6 | File deletion + quota reclaim | Manual (live Supabase RPC) | PENDING LIVE ENV |
| 7 | Storage quota exceeded rejection | Automated unit + Manual live | Unit: run via `npm test`; live RPC PENDING LIVE ENV |
| 8 | File version creation | Manual (live Supabase RPC) | PENDING LIVE ENV |
| 9 | Previous version download & restore | Manual (live Supabase) | PENDING LIVE ENV |
| 10 | Share link generation (CSPRNG + SHA-256) | Automated unit + Manual live | Unit: run via `npm test`; live PENDING LIVE ENV |
| 11 | Share link expiration check | Automated unit + Manual live | Unit: run via `npm test`; live PENDING LIVE ENV |
| 12 | Share link revocation check | Automated unit + Manual live | Unit: run via `npm test`; live PENDING LIVE ENV |
| 13 | Unauthorized access (missing/bad JWT) | Manual (Edge Function `401`) | PENDING LIVE ENV |
| 14 | Cross-tenant isolation (Tenant A vs B) | Manual (2 separate users + RLS) | PENDING LIVE ENV |
| 15 | Public `GET /health` endpoint | Manual (`curl` after deploy) | PENDING LIVE ENV |
| 16 | Invalid file type rejection | Automated unit + Manual live | Unit: run via `npm test`; live PENDING LIVE ENV |
| 17 | Concurrent quota updates (`FOR UPDATE`) | Manual (parallel POST requests) | PENDING LIVE ENV |
| 18 | Expired auth session handling | Manual (JWT expiry) | PENDING LIVE ENV |
