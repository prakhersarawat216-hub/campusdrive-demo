# CampusDrive — Cloud Architecture

**Author:** Prakher Sarawat (`2500320100838`, Section `CSE25`)  
**Institution:** ABES Engineering College  
**Subject:** Fundamental Cloud Computing (`25VA302`) — Problem Statement 3

## Architecture Diagram

```mermaid
flowchart TD
    U[Student / Admin Browser] -->|HTTPS| V[React + Vite SPA on Vercel]
    V -->|JWT Auth & Session| SA[Supabase Auth]
    V -->|REST + Bearer JWT| EF[Supabase Edge Functions]
    V -->|RLS-Protected PostgREST & RPC| PG[(PostgreSQL Database)]
    V -->|Signed URLs Only| ST[(Supabase Object Storage - Private Bucket)]
    EF -->|Token Hash Verification & Signed URLs| PG
    EF -->|Object Operations| ST
    EF -->|GET /health| H[Public Health Check HTTP 200]
```

```text
User (Browser)
  |
  v
React Frontend on Vercel (Static CDN + HTTPS)
  |
  +---> Supabase Auth (JWT Authentication & Session Persistence)
  |
  +---> Supabase Edge Functions (Stateless REST API + /health + Share Token Resolver)
  |         |
  |         +---> PostgreSQL Database (8 Tables + Row Level Security + Atomic RPCs)
  |         +---> Supabase Object Storage (Private Bucket: {tenant_id}/{file_id}/v{n}_name)
```

## Core Cloud Concepts Demonstrated

1. **Software as a Service (SaaS):** Students access CampusDrive directly through a browser with no local server or installation needed.
2. **Multi-Tenancy (Shared Database, Isolated Schemas via RLS):** All departments and student clubs share one PostgreSQL database and one private storage bucket, yet every row carries a `tenant_id` enforced by Row Level Security policies. Tenant A cannot read, update, or delete Tenant B's files even with forged client requests.
3. **Cloud Object Storage:** Binary file contents live in Supabase Storage (`campusdrive-files`, **private**). PostgreSQL stores only structured metadata, checksums, and storage object paths — never raw binary blobs in rows.
4. **Stateless Application Design:** Edge Functions keep zero per-user session state in memory between requests. Authentication travels as a signed JWT bearer token on every request, enabling horizontal scaling.
5. **REST API Architecture:** Standardized routes (`/health`, `/tenants`, `/storage/usage`, `/files`, `/files/:id`, `/files/:id/versions`, `/files/:id/share`, `/share/:token`) with appropriate HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `410`, `413`, `429`, `500`).
6. **Atomic Concurrency Control:** Storage quota enforcement uses `SELECT ... FOR UPDATE` inside PostgreSQL RPC transactions so two simultaneous uploads can never exceed the tenant's allocated quota.
7. **Cloud Availability & Zero-Cost Deployment:** Frontend deploys globally via Vercel's CDN; backend runs on Supabase's managed free tier with zero credit-card requirement.

## Scaling to ~800 Students (Honest Capacity Analysis)

> **Important:** Supabase and Vercel **free tiers do NOT guarantee 800 simultaneous active users**. This section explains the architectural bottlenecks and how the platform scales to support ~800 students.

| Dimension | Free-Tier Consideration | Scaling Strategy for ~800 Students |
|---|---|---|
| **Concurrency** | Sudden lab/exam rushes spike concurrent API requests. | Stateless Vercel CDN + Edge Functions scale horizontally; add PgBouncer transaction pooling for database connections. |
| **DB Connection Limits** | Direct Postgres connections are limited on free plans. | Use Supabase's pooled connection string (`pooler`) and concise RPC transactions (`SELECT ... FOR UPDATE` held only for metadata writes, never during file bytes transfer). |
| **Storage & Bandwidth** | Binary downloads directly from Storage consume egress quota. | Keep uploads/downloads flowing directly between browser and Storage via short-lived signed URLs (offloading Edge Function memory & bandwidth). Add CDN caching for non-sensitive static assets. |
| **Rate Limiting** | Free-tier endpoints can be overwhelmed by accidental loops or abuse. | Per-isolate rate limiting is included in `api/index.ts`; for production scale, move counters to Redis/Upstash or Cloudflare WAF rules. |
| **Load Testing** | Never assume capacity without measurement. | Run `k6` or Artillery tests against staging to measure p95 latency, error rate, and quota race safety before peak campus events. |
