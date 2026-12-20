# TokenWise Developer Log (`DEVLOG.md`)

Chronological engineering log summarizing development sessions across the TokenWise build. For full technical details on architecture, bugs, and audit resolutions, see [BUILD_LOG.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/BUILD_LOG.md).

---

## 2026-12-17 — Architecture, Cost Engine & End-to-End Guest Reports

### Session 1: Project Initialization (`2ab4760`)
- **Completed:** Bootstrapped Next.js `16.5.3` App Router with strict TypeScript, Tailwind CSS v4, `shadcn/ui` (`@base-ui/react`), Zod, Recharts, and Vitest. Created `/`, `/workload` (placeholder), and `/report/[id]` (placeholder) plus initial `README.md` and `ARCHITECTURE.md`.
- **Verification:** Baseline build, typecheck, and 3 foundational tests in `tests/architecture.test.ts` passed.

### Session 2: Visual Refinement & Manual Workload Intake
- **Completed:** Added dark-navy/teal terminal preview on `/` (explicitly labeled illustrative data), built multi-workload configuration in `features/workload/` (`workload-workspace.tsx`, `workload-form.tsx`, `workload-list-panel.tsx`), Zod form validation, and SSR-safe `localStorage` persistence.

### Session 3: Gemini Plain-English Workload Intake
- **Completed:** Integrated `@google/genai` server-side in `POST /api/workload/parse` with JSON Schema extraction, field-level provenance (`provided` / `inferred` / `missing`), `unresolvedModelName` handling, per-IP fixed-window rate limiting, fail-closed `UnconfiguredDurableBudgetGuard` production gate, and `PROMPTS.md`.

### Session 4: Model Catalogue, Quality Tiers & Selection Hardening
- **Completed:** Compiled `MODEL_CATALOG` (`lib/model-catalog.ts`) covering 42 models across 7 providers verified against official provider pricing docs (`PRICING_SOURCES.md`) and documented task tiers (`MODEL_TIERS.md`).
- **Bug Fixed:** Resolved legacy `localStorage` provider/model mismatch on `"Nightly Ticket Classification"` (`Gemini 2.5 Pro`).
- **Hardening:** Added explicit `frontierEligible: boolean` (6 curated frontier models), excluded deprecated/retired/unverified-enterprise models, enforced deterministic `model.id` tie-breaking, and excluded unpriced candidates from cheapest-cost sorting.

### Session 5: Deterministic Cost Engine & Read-Only Correctness Audit
- **Completed:** Built `lib/cost-engine/` (`pricing-resolver.ts`, `model-cost.ts`, `levers.ts`, `analyze-workloads.ts`) separating standalone lever math from the 5-lever sequential non-double-counting pipeline.
- **Audit Fixes:** Fixed context-overflow fallback (`no_eligible_model` with `null` optimized cost), removed frozen production `asOfDate` fallback, proportionally allocated global explicit-cache assumptions across routed slices, preserved fixed cache storage fees under non-stacking batch, made `CalculationLineItem.amountUsd` nullable, and separated `compliance_upgrade` negative savings.

### Session 6: Milestone A–D UI Integration & Supabase Guest Sharing (`a8d020d`)
- **Completed:** Added `POST /api/workload/analyze`, built 7 Milestone B report components in `features/report/`, wired `WorkloadReview` + `CalculationOptionsPanel` with fingerprint invalidation, authored `supabase/migrations/202612170001_create_reports_table.sql`, built `POST /api/reports` & `POST /api/reports/[id]/share` with 256-bit SHA-256 hashed share/management tokens, implemented `/report/[id]` historical snapshot rendering, and pushed `a8d020d` to GitHub (`106/106` tests passing).

---

## 2026-12-20 — Production Supabase Fixes, Vercel Deployment & Durable AI Spend Controls

### Session 7: Root-Cause Diagnosis & Fixes for Report Saving + Navigation UX (`a363fde`)
- **Problem Investigated:** `POST /api/reports` returned opaque HTTP `500 PERSISTENCE_FAILED` when saving reports.
- **Root Causes Found (Read-Only Live Diagnostics):**
  1. `SUPABASE_URL` included `/rest/v1/`, producing `.../rest/v1/rest/v1/reports` -> HTTP `404` `PGRST125`.
  2. With root origin fixed, `sb_secret_...` authenticated cleanly as `service_role`, but PostgreSQL rejected writes with `42501: permission denied for table reports`.
- **Fixes Applied:** Added strict root-URL validation in `lib/env.ts`, created `202612200001_grant_service_role_reports.sql`, added sanitized `{ operation, code, status }` stderr logging, replaced the unresponsive `/workload` header CTA with `<HeaderWorkloadCta />` inside `<Suspense>` (fixing Next.js 16 `cacheComponents: true` prerendering), added `scroll-mt-20` on the manual form, verified `110/110` tests + build, and pushed `a363fde`.
- **Deployment Status:** Deployed to Vercel; live Supabase report creation and guest sharing confirmed working after applying the grant migration and fixing `SUPABASE_URL`.

### Session 8: Durable Atomic AI Daily Spend Controls (`9330946`)
- **Problem:** Production AI intake rightly failed closed (`503 BUDGET_GUARD_UNCONFIGURED`) because Vercel lambdas had no shared durable budget store.
- **Completed:** Authored `202612200002_create_ai_daily_usage.sql` (`ai_daily_usage` + `reserve_ai_daily_budget` RPC with `SELECT ... FOR UPDATE` row locking), implemented `SupabaseDurableBudgetGuard` and catalog-based `estimateMaxGeminiRequestCostCents` (`4` cents/request on `gemini-4-hydrogen`, `50` req/day & `$5.00/day` caps), added concurrency + fail-closed tests (`113/113` tests passing, clean production build), and committed `9330946` locally after migration was applied to live Supabase.

### Session 9: Submission Documentation Pack
- **Completed:** Authored `BUILD_LOG.md`, `DEVLOG.md`, `RETRO.md`, `GTM.md`, `UNIT_ECONOMICS.md`, `CUSTOMER_CONVERSATIONS.md`, `LANDING_COPY.md`, `METRICS.md`, and updated `README.md` to reflect the shipped product accurately.
