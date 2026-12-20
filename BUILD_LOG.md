# TokenWise — Engineering Build Log

This document is the chronological technical record of how **TokenWise — LLM Cost Optimizer** was architected, implemented, audited, debugged, tested, and prepared for production deployment on Vercel + Supabase.

> **Verification Scope Note:** Automated checks (`vitest run`, `tsc --noEmit`, `eslint`, `npx next build --webpack`) run locally with mocked Gemini and Supabase RPC/repository adapters. Live Vercel deployment and Supabase SQL migration execution (`202612170001`, `202612200001`, `202612200002`) were performed manually against the hosted project as recorded in each phase below.

---

## Timeline Overview

| Phase | Date (IST) | Commit | Key Milestone |
| :--- | :--- | :--- | :--- |
| **Phase 0** | `2026-12-17 16:34` | `2ab4760` | Project initialization, TypeScript/Tailwind v4/shadcn architecture, landing & placeholder routes |
| **Phase 1** | `2026-12-17` | `a8d020d` | Visual polish (terminal preview) + functional multi-workload manual intake & `localStorage` |
| **Phase 2** | `2026-12-17` | `a8d020d` | Plain-English Gemini AI workload intake (`POST /api/workload/parse`) + provenance review |
| **Phase 3** | `2026-12-17` | `a8d020d` | Verified 42-model, 7-provider pricing catalogue, quality tiers & selection-policy hardening |
| **Phase 4** | `2026-12-17` | `a8d020d` | Deterministic 5-lever cost calculation engine + read-only audit & math correctness fixes |
| **Phase 5** | `2026-12-17 22:13` | `a8d020d` | Server calculation API, 7 report components, `/workload` results flow & Supabase guest reports |
| **Phase 6** | `2026-12-20 21:20` | `a363fde` | Live Supabase failure diagnosis (`PGRST125` + `42501`), safe logging, header CTA & scroll fixes |
| **Phase 7** | `2026-12-20 22:06` | `9330946` | Durable atomic Supabase daily spend controls (`reserve_ai_daily_budget` RPC) for Vercel |

---

## Phase 0 — Architecture Initialization (`2ab4760`)

- **Stack Established:** Next.js `16.5.3` (App Router with `cacheComponents: true` and `partialPrefetching: true` in [next.config.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/next.config.ts)), TypeScript (strict mode), Tailwind CSS v4, `shadcn/ui` (`@base-ui/react`), Lucide React, Zod `^4.6.7`, `@supabase/supabase-js` `^2.120.1`, Recharts `^3.11.3`, and Vitest `^5.1.2`.
- **Directory Structure:** Separated `app/` (routes + API boundaries), `components/` (`ui/` + `layout/` + `brand/`), `features/` (`landing/`, `workload/`, `report/`), `lib/` (pure domain logic & adapters), `types/` (shared TypeScript contracts), and `tests/`.
- **Initial Routes:** Built the landing page `/` (`HeroSection`, `HowItWorksSection`, `BenefitsSection`, `CtaSection`), plus route placeholders at `/workload` and `/report/[id]`.
- **Decision:** Deliberately avoided inventing fake pricing numbers or running cost math on the landing page until verified provider documentation and Zod schemas were in place.

---

## Phase 1 — Visual Refinement & Manual Workload Intake (`a8d020d`)

- **Landing Refinement:** Added restrained dot-grid depth, radial teal gradients, subtle `150–200ms` surface transitions (`prefers-reduced-motion` aware), monospace technical typography (`Geist_Mono`), and a terminal-inspired optimization preview in [hero-section.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/landing/hero-section.tsx) explicitly labeled `Illustrative Preview` (`-$1,420/mo` example).
- **Manual Workload Workspace (`features/workload/`):**
  - Built [workload-workspace.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/workload-workspace.tsx), [workload-list-panel.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/workload-list-panel.tsx), and [workload-form.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/workload-form.tsx).
  - Supports multi-workload drafts with independent validation state, two-step delete confirmation plus an undo banner, and safe SSR-compatible `localStorage` persistence (`tokenwise.workloads.v1` via `useSyncExternalStore` in [storage.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/storage.ts)).
  - Enforces strict Zod validation (`workloadEntrySchema`, `workloadCollectionSchema` in [schemas.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/schemas.ts)): positive whole-number monthly requests, non-negative input/output token counts, `0–100%` caching/batch percentages, 6 task categories, 3 quality tiers, and strict provider-model pairing.

---

## Phase 2 — Plain-English AI Workload Intake (`POST /api/workload/parse`)

- **SDK & Prompt Architecture:** Integrated Google's official `@google/genai` SDK (`ai.interactions.create`) server-side only in [gemini-workload-parser.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/ai/gemini-workload-parser.ts) with `store: false`, `temperature: 0`, `max_output_tokens: 4096`, `15s` timeout, and JSON Schema structured output (`GEMINI_EXTRACTION_JSON_SCHEMA`). System instructions are documented in [PROMPTS.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/PROMPTS.md) and built dynamically in [prompts.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/ai/prompts.ts).
- **Anti-Hallucination & Provenance:** Every extracted field carries `{ value, provenance: "provided" | "inferred" | "missing", note }` validated by [extraction-schemas.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/extraction-schemas.ts). Missing fields must return `null` (Zod rejects `"missing"` fields with fabricated numbers or `"provided"` fields with `null`), and uncataloged models preserve `unresolvedModelName` for manual resolution in [extracted-workload-review.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/extracted-workload-review.tsx).
- **Abuse & Budget Guardrails:** Added [rate-limit.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/ai/rate-limit.ts) (`FixedWindowRateLimiter`, ignoring `X-Forwarded-For` unless `TRUSTED_PROXY_HEADERS=true`) and [budget-guard.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/ai/budget-guard.ts), initially failing closed in production (`UnconfiguredDurableBudgetGuard`) rather than falsely claiming an in-memory counter enforced a `$5/day` cap.
- **Manual Fallback:** Errors (`400`, `429`, `502`, `503`, `504`) in [ai-intake-section.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/ai-intake-section.tsx) display amber fallback banners with a direct `"Configure manually"` action.

---

## Phase 3 — Verified Model Catalogue & Quality-Tier Selection

- **Central Catalogue ([lib/model-catalog.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/model-catalog.ts)):** Recorded **42 models** across **7 providers** (`openai`, `anthropic`, `google-gemini`, `mistral`, `deepseek`, `groq`, `together-ai`), verified on `2026-12-17` against official provider pricing pages documented in [PRICING_SOURCES.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/PRICING_SOURCES.md). Unlisted/retired/enterprise-only rates are explicitly `null` rather than estimated.
- **Bug Fixed — Legacy Model ID Hydration:** Manual testing exposed a provider/model mismatch on `"Nightly Ticket Classification"` (`Google Gemini` / `Gemini 2.5 Pro` showing `Selected model does not belong to the chosen provider` due to legacy vs. current catalog IDs). Fixed [storage.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/storage.ts) and [providers.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/providers.ts) hydration/compatibility without altering user volumes, tokens, or silently swapping models.
- **Quality & Selection Policy ([lib/model-selection.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/model-selection.ts), [MODEL_TIERS.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/MODEL_TIERS.md)):**
  - Replaced `tier === "flagship"` inference with explicit `frontierEligible: boolean` on every model (**6 curated frontier models**: `gpt-6.3-astra`, `claude-opus-5-5`, `gemini-4-carbon`, `mistral-large-latest`, `deepseek-v4-pro`, `moonshotai/Kimi-K3.1-Pro`), excluding previous-generation flagships like `gpt-4.1`.
  - Enforced availability rules (`available` default; `preview` only with explicit opt-in and visible warning; `deprecated`/`retired` excluded; `enterprise-only` fail-closed via `getUnconfiguredEnterpriseEntitlement()` regardless of caller hints).
  - Hardened tie-breaking (`model.id.localeCompare`), excluded missing/`null`/incomplete pricing from cheapest ranking (moving them to `unpricedSuitableCandidates`), and preserved `no_eligible_model` without fallback when `qualityRequirement === "must-stay-frontier"`.

---

## Phase 4 — Deterministic Cost Calculation Engine & Correctness Audit Fixes

Implemented pure deterministic calculation modules under `lib/cost-engine/`:
- [pricing-resolver.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/cost-engine/pricing-resolver.ts): Resolves `asOfDate`, structured `scheduledChanges` (e.g., `gemini-3.8-flash` scheduled transition on `2027-01-01`), long-context thresholds (`272,000` tokens on GPT-6 series; `100,000` tokens on `claude-haiku-5-5`), and `contextWindowTokens` overflow checks.
- [model-cost.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/cost-engine/model-cost.ts) & [levers.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/cost-engine/levers.ts): Computes baseline monthly spend, standalone levers (`isAdditive: false`), and sequential non-double-counting optimization (`Downgrade -> Routing (default 20% simple / 80% complex assumed split) -> Prompt Caching -> Batch Processing -> Committed Capacity (opt-in 20% assumed flat discount)`).
- [analyze-workloads.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/cost-engine/analyze-workloads.ts): Aggregates multi-workload portfolios while preserving full floating-point precision internally and keeping `null` baseline/optimized costs uncoerced.

### Read-Only Audit Findings Resolved Before UI Connection
1. **Context Overflow Fallback:** Prevented overflowing baseline models from being reused as optimized cost; returns `no_eligible_model` with `optimizedMonthlyCostUsd: null` while preserving valid baseline cost.
2. **Effective Pricing Dates:** Removed frozen production date fallback; production requires explicit UTC `asOfDate` (non-production fallback `2026-12-17` emits a warning), and incomplete scheduled transitions cannot be masked by long-context pricing.
3. **Routed Explicit Caching:** Added `byModelId` / `byRoutingRole` overrides and proportional allocation when only global cache write/storage assumptions exist, preventing double-charging both routed models.
4. **Non-Stacking Batch + Fixed Cache Fees:** Separated variable per-request cache costs from fixed monthly cache write/storage charges so moving partial traffic to batch never double-discounts or deletes required storage fees.
5. **Null Explanation Fidelity & Compliance Upgrades:** Changed `CalculationLineItem.amountUsd` to `number | null`, separated `"compliance_upgrade"` negative savings from downgrades, and calculated stacked batch component-wise so storage fees are never discounted.

---

## Phase 5 — Server Boundary, Report Components, `/workload` Integration & Guest Sharing (`a8d020d`)

- **Milestone A (Server Boundary):** Created `POST /api/workload/analyze` ([analyze-route-handler.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/cost-engine/analyze-route-handler.ts), [schemas.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/cost-engine/schemas.ts)) enforcing server UTC `asOfDate`, payload bounds (`<= 25` workloads), fail-closed enterprise checks, `PersistedCostReportV1` snapshot contracts ([types/report.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/types/report.ts)), and null-safe `formatUsdOrNull` / `formatPercentOrNull` ([lib/format.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/format.ts)).
- **Milestone B (Reusable Report Views):** Built 7 pure prop-driven components under `features/report/` (`PortfolioKpiCards`, `LeverBreakdownCard`, `WorkloadAnalysisCard`, `TopCandidatesPanel`, `PortfolioComparisonTable`, `CostComparisonChart` via Recharts, and `AssumptionsWarningsPanel`).
- **Milestone C (`/workload` Connection):** Added [calculation-options-panel.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/calculation-options-panel.tsx), [analysis-client.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/analysis-client.ts), and connected [workload-review.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/workload-review.tsx) with deterministic `(workloads, options)` fingerprinting so edits hide stale results.
- **Milestone D (Persistent Guest Reports):**
  - Created [202612170001_create_reports_table.sql](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/supabase/migrations/202612170001_create_reports_table.sql) (`public.reports` with `BEFORE UPDATE` immutability trigger and `force row level security` blocking `anon`/`authenticated`).
  - Implemented 256-bit cryptographic share + management tokens hashed with SHA-256 and verified via `timingSafeEqual` ([tokens.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/reports/tokens.ts)).
  - Implemented `POST /api/reports` (recalculates server-side, ignoring client totals), `POST /api/reports/[id]/share` (revoke/rotate via `managementToken`), and `<Suspense>`-wrapped `/report/[id]?token=...` ([app/report/[id]/page.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/app/report/[id]/page.tsx)) rendering stored snapshots verbatim without recalculating.
  - Added security headers in [next.config.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/next.config.ts) (`Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, `Cache-Control: private, no-store, max-age=0, must-revalidate`) and wired [save-report-panel.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/save-report-panel.tsx).

---

## Phase 6 — Post-Deploy Diagnostics & Supabase/UX Fixes (`a363fde`)

During live verification, saving reports failed with HTTP `500 PERSISTENCE_FAILED`. Read-only live Supabase diagnostics uncovered two distinct root causes, alongside a CTA navigation UX issue:

1. **Bug 1 — `SUPABASE_URL` Path Suffix (`PGRST125`, HTTP `404`):**
   - `.env.local` contained `/rest/v1/` on `SUPABASE_URL`. Because `@supabase/supabase-js` appends `rest/v1` internally (`new URL('rest/v1', baseUrl)`), requests went to `.../rest/v1/rest/v1/reports` and PostgREST returned `PGRST125: Invalid path specified in request URL`.
   - **Fix:** Added `supabaseRootUrlSchema` in [lib/env.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/env.ts) rejecting `/rest/v1/`, subpaths, or query strings cleanly, and decoupled non-Supabase runtime checks (`getRuntimeGuardEnv`) so AI intake & cost analysis stay available if Supabase env vars fail validation.
2. **Bug 2 — Missing `service_role` Table Grants (`42501`, HTTP `403`):**
   - Testing against the corrected root URL proved `sb_secret_...` keys work with `@supabase/supabase-js@2.120.1` and authenticate as `service_role`, **but** PostgreSQL returned `42501: permission denied for table reports` because RLS-bypassing `service_role` still requires explicit SQL table privileges.
   - **Fix:** Created follow-up migration [202612200001_grant_service_role_reports.sql](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/supabase/migrations/202612200001_grant_service_role_reports.sql) granting `USAGE` on `public` and `SELECT, INSERT, UPDATE` on `public.reports` to `service_role` while keeping `anon`/`authenticated` revoked.
3. **Observability Fix:** Added `ReportPersistenceError` and `logSafePersistenceError()` in [repository.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/reports/repository.ts) logging only JSON `{ operation, code, status }` to stderr (never URLs, keys, or payloads).
4. **Navigation & Scroll Fixes + Next.js 16 Prerender Catch:**
   - Replaced the unresponsive same-route `"Analyse my AI costs"` header link on `/workload` with [header-workload-cta.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/components/layout/header-workload-cta.tsx) rendering `aria-current="page"` `"Workload workspace"` on `/workload` and preserving the homepage/report CTA everywhere else.
   - Added `scroll-mt-20` to `#manual-workload-form` in [workload-workspace.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/features/workload/workload-workspace.tsx).
   - Caught a `cacheComponents: true` prerender error (`usePathname()` in `HeaderWorkloadCta` outside `<Suspense>` on `/report/[id]`) during `npx next build --webpack`; wrapped `<HeaderWorkloadCta />` inside `<Suspense>` in [site-header.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/components/layout/site-header.tsx), resolving the build error cleanly.

> *Result after applying fixes and deploying commit `a363fde` to Vercel + running the SQL grant migration:* Production Supabase report creation and private guest sharing were confirmed operational.

---

## Phase 7 — Durable Gemini Daily Spend Controls (`9330946`)

After deploying to Vercel, `POST /api/workload/parse` returned HTTP `503 BUDGET_GUARD_UNCONFIGURED` (`"AI intake is temporarily unavailable until durable daily spend controls are connected..."`) by design, because production refused to trust in-memory counters.

- **Atomic PostgreSQL Ledger ([202612200002_create_ai_daily_usage.sql](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/supabase/migrations/202612200002_create_ai_daily_usage.sql)):**
  - Created `public.ai_daily_usage` (locked down with `force row level security` and zero `anon`/`authenticated` access) and `public.reserve_ai_daily_budget(...)` (`security definer`, granted only to `service_role`).
  - Uses `INSERT ... ON CONFLICT (usage_date) DO NOTHING` followed by `SELECT ... FOR UPDATE` row locking so concurrent Vercel lambdas serialize on the UTC day row and cannot overshoot either cap.
- **Dual-Ceiling Enforcement ([lib/ai/budget-guard.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/ai/budget-guard.ts)):**
  - Enforces both `AI_INTAKE_DAILY_LIMIT` (default `50` requests/UTC day) and `AI_INTAKE_DAILY_BUDGET_CENTS` (default `500` cents = `$5.00/day`).
  - Reserves conservative worst-case per-request cost (`estimateMaxGeminiRequestCostCents`: `4` cents for `gemini-4-hydrogen` at `2,500` max input + `4,096` `max_output_tokens`, or `10` cents conservative fallback for uncataloged models) **before** calling Gemini.
  - Fails closed (`503 BUDGET_GUARD_UNAVAILABLE`) on any DB/RPC error without calling Gemini or leaking DB internals.

---

## Final Automated Verification Summary

- **Unit & Integration Suite (`npm run test`):** **11 test files passed, 113/113 tests passed** (mocked Gemini & mocked Supabase/RPC clients).
- **TypeScript (`npm run typecheck`):** Passed (`0` errors).
- **ESLint (`npm run lint`):** Passed (`0` warnings/errors).
- **Production Build (`npx next build --webpack`):** Passed (`0` errors; all 9 static, partial-prerendered, and dynamic routes built with `cacheComponents: true`).
- **Git Sync Note:** Commit `9330946` (`feat: enable durable Gemini daily spend controls`) is committed locally on `main`; pushing `9330946` to `origin/main` awaits local `git push origin main`.
