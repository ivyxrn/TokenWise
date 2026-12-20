# TokenWise Architecture

> Updated for Milestone 2: Plain-English AI Workload Intake (`POST /api/workload/parse` + Google Gemini `@google/genai`).

## 1. Proposed System Architecture

TokenWise follows a modular **Next.js App Router** architecture combining React Server Components for route entrypoints, server-side API boundaries for external AI calls, and pure TypeScript/Zod validation and calculation layers.

```text
app/
├── api/
│   ├── workload/analyze/ -> Server-only POST endpoint for deterministic portfolio calculation
│   └── workload/parse/   -> Server-only POST endpoint for plain-English extraction
├── workload/             -> Dual-mode intake page (AI + manual)
├── report/[id]/          -> Shareable report route (placeholder)
└── page.tsx              -> Landing page
components/               -> Shared brand, layout, and shadcn/ui primitives
features/
├── landing/              -> Landing page sections
├── workload/             -> Manual form, AI intake UI, extraction review, schemas, storage
└── report/               -> Shared results presentation cards, Recharts chart & warnings modules (plus report placeholder)
lib/
├── ai/                   -> Gemini client wrapper, prompts, rate limiter, budget guard, route handler
├── cost-engine/          -> Deterministic pricing resolver, model cost, lever & portfolio calculators, Zod schemas & route handler
├── constants.ts          -> Route and site constants
├── env.ts                -> Zod-validated server/public env configuration
├── format.ts             -> Null-safe USD and percentage formatting utilities
├── model-catalog.ts      -> Central verified model & pricing catalogue (single source of truth)
├── model-selection.ts    -> Pure availability, frontier, pricing-completeness & tier-selection policy
└── providers.ts          -> Provider/model selector helpers derived from model-catalog.ts
types/
├── cost-engine.ts        -> Deterministic cost calculation, assumption & lever breakdown contracts
├── model-catalog.ts      -> Strongly typed pricing, caching, batch, scheduled & task-suitability contracts
├── report.ts             -> Versioned PersistedCostReportV1 and API response contracts
└── workload.ts           -> Workload configuration and domain contracts
tests/                    -> Vitest unit & mocked integration tests
```

## 2. Application Modules

1. **Landing & Marketing (`features/landing/`)**
   - Public overview at `/` with terminal-inspired preview and navigation to `/workload`.
2. **Manual Workload Configuration (`features/workload/workload-workspace.tsx`, `workload-form.tsx`, `workload-list-panel.tsx`, `workload-review.tsx`, `calculation-options-panel.tsx`, `analysis-client.ts`)**
   - Multi-workload management with `localStorage` persistence (`useSyncExternalStore`) and strict `workloadEntrySchema` validation.
   - Step 2 (`WorkloadReview`) configures `CostCalculationOptions` (`CalculationOptionsPanel`), validates client options, submits `WorkloadConfig[]` + options to `POST /api/workload/analyze`, validates responses via `analyzeWorkloadResponseSchema`, renders `features/report/` views, and invalidates results automatically whenever workloads or calculation options change.
3. **Plain-English AI Intake & Review (`features/workload/ai-intake-section.tsx`, `extracted-workload-review.tsx`, `extraction-schemas.ts`)**
   - Captures natural-language descriptions (up to 4,000 chars), displays provenance (`provided`, `inferred`, `missing`), preserves unresolved model names, allows editing all fields, and appends user-confirmed workloads into the manual workspace without overwriting existing entries.
4. **Server-Side Gemini Adapter (`lib/ai/gemini-workload-parser.ts`, `lib/ai/prompts.ts`, `lib/ai/parse-route-handler.ts`)**
   - Uses `@google/genai` (`ai.interactions.create`) with `GEMINI_API_KEY` on the server only, configurable `GEMINI_MODEL` (default `gemini-4-hydrogen`), `store: false`, `temperature: 0`, `response_format` JSON Schema enforcement, and a 15-second timeout.
5. **Rate Limiting & Budget Guard (`lib/ai/rate-limit.ts`, `lib/ai/budget-guard.ts`)**
   - Per-IP fixed-window rate limiter (`resolveClientIp` respects `X-Forwarded-For` only when `TRUSTED_PROXY_HEADERS=true`) and `DailyBudgetGuard` abstraction.
6. **Deterministic Cost Engine (`lib/cost-engine/`, `types/cost-engine.ts`, `types/report.ts`) & Server Boundary**
   - Pure TypeScript engine (`pricing-resolver.ts`, `model-cost.ts`, `levers.ts`, `analyze-workloads.ts`) requiring an explicit `asOfDate` in production (falling back to `2026-12-17` with a warning only in non-production/test contexts), enforcing context-window limits without falling back to overflowing baseline models, preserving `null` amounts on unpriced lines, ranking candidates by standard uncached/unbatched spend, allocating explicit cache assumptions proportionally across routed slices (when global-only assumptions are supplied), preserving fixed cache storage/write overhead under non-stacking batch evaluation, applying component-wise stacked batch discounts, and disclosing default 20%/80% routing splits and optional 20% committed-capacity assumptions.
   - Standalone lever scenarios (`isAdditive: false`) remain distinct from the sequential non-double-counting pipeline (`Downgrade -> Routing -> Caching -> Batch -> Committed Capacity`, `isAdditive: true`).
   - Server calculation endpoint `POST /api/workload/analyze` (`lib/cost-engine/analyze-route-handler.ts`, validated via `lib/cost-engine/schemas.ts`) enforces per-IP rate limiting, bounded `WorkloadConfig[]` and `CostCalculationOptions` validation, authoritative server UTC `asOfDate`, fail-closed enterprise entitlement enforcement, and `PersistedCostReportV1` snapshot contracts (`types/report.ts`).
7. **Shared Results Presentation & `/workload` Results Connection (`features/report/`, `features/workload/workload-review.tsx`)**
   - Pure prop-driven UI presentation layer built on TokenWise's dark navy & teal/emerald/amber visual tokens (`PortfolioKpiCards`, `LeverBreakdownCard`, `WorkloadAnalysisCard`, `TopCandidatesPanel`, `PortfolioComparisonTable`, `CostComparisonChart` via Recharts, and `AssumptionsWarningsPanel`), wired into Step 2 of `/workload` via `POST /api/workload/analyze` without client-side cost calculation or stale-result reuse.
   - Preserves `null` values (`"Unavailable"`), distinguishes `"compliance_upgrade"` negative savings from genuine savings, visibly renders preview warnings and incomplete caching assumptions, and keeps standalone levers separate from sequential additive totals. Supabase persistence on `/report/[id]` remains Milestone D.

## 3. AI Intake Data Flow

```text
[User enters plain-English description on /workload]
        │  (client validates non-empty & <= 4,000 chars)
        ▼
[POST /api/workload/parse]
        ├─► Rate Limiter (FixedWindowRateLimiter; trusted-proxy-aware IP key)
        ├─► Request Validation (parseWorkloadRequestSchema)
        ├─► Daily Budget Guard (InMemoryDevBudgetGuard in dev; fail-closed in prod without durable store)
        └─► Gemini Interactions API (@google/genai, store: false, JSON Schema)
                │
                ▼
        [JSON.parse + Zod workloadExtractionResponseSchema]
                │  (enforces catalog IDs, provenance invariants, numeric bounds)
                ▼
[Editable Extracted Review UI]
        ├─► Shows Provided / Inferred / Missing badges + unresolvedModelName alerts
        ├─► User edits any fields & resolves missing items
        └─► Clicks "Add reviewed workloads"
                │
                ▼
[Appended to WorkloadWorkspace + saved to localStorage]
```

## 4. Planned Integrations

- **Google Gemini API (`@google/genai` — Implemented for Intake Only):** Server-side structured extraction via `ai.interactions.create()`. Never used for cost math or model recommendations.
- **Supabase (`@supabase/supabase-js` — Implemented for Persistent Reports & Durable AI Budget Ledger):** Server-only admin persistence of immutable `PersistedCostReportV1` snapshots (`public.reports`), SHA-256 token hashes, share-link lifecycle updates (`revoked` / `rotated`), and the atomic daily Gemini intake ledger (`public.ai_daily_usage` + `public.reserve_ai_daily_budget`). Lead capture remains a planned future addition.
- **Recharts (Implemented in Report Presentation):** Interactive baseline vs. optimized monthly cost comparison chart (`CostComparisonChart`).

## 5. Security & Budget Guard Considerations

- **Secret Isolation:** `GEMINI_API_KEY` is read exclusively in server code (`lib/ai/gemini-workload-parser.ts`), never prefixed with `NEXT_PUBLIC_`, never logged, and never returned in HTTP responses.
- **Sanitized Error Handling:** Upstream Gemini errors, invalid keys, timeouts, rate limits, and Zod validation failures return generic public error codes and fallback guidance—never stack traces or SDK internals.
- **Trusted Proxy Awareness:** `resolveClientIp` ignores `X-Forwarded-For` and `X-Real-IP` unless `TRUSTED_PROXY_HEADERS="true"`, preventing header-spoofing bypasses.
- **Prompt Injection Defense:** User text is isolated inside `<workload_description>` tags, paired with `temperature: 0`, strict JSON Schema output, and server-side Zod validation against `PROVIDER_CATALOG`.
- **$5/Day Spend Cap Architecture (Durable Supabase Ledger Implemented):** `SupabaseDurableBudgetGuard` (`lib/ai/budget-guard.ts`) invokes the PostgreSQL RPC `public.reserve_ai_daily_budget` (`supabase/migrations/202612200002_create_ai_daily_usage.sql`), which acquires a row-level `FOR UPDATE` lock on `public.ai_daily_usage` per UTC date and atomically enforces both `AI_INTAKE_DAILY_LIMIT` (default `50` requests/day) and `AI_INTAKE_DAILY_BUDGET_CENTS` (default `500` cents = `$5.00`/day using conservative per-request worst-case cost computed from `MODEL_CATALOG`, `MAX_DESCRIPTION_LENGTH = 4,000`, and `max_output_tokens = 4,096`). If Supabase credentials are missing or the database is unreachable/errors, production fails closed with HTTP `503` (`BUDGET_GUARD_UNCONFIGURED` / `BUDGET_GUARD_UNAVAILABLE`). Local development falls back to `InMemoryDevBudgetGuard` only when Supabase is not configured.
- **Enterprise-Only Model Entitlement Boundary:** TokenWise currently has no user authentication or organization billing tables. In `lib/model-selection.ts`, caller-supplied flags (such as `hasAccess: true`) are intentionally ignored and `getUnconfiguredEnterpriseEntitlement()` fails closed (`undefined`). `POST /api/workload/analyze` strips any client-supplied `verifiedEntitlement` or `hasAccess` hints so enterprise-only models remain excluded until real server-side Supabase Auth + organization entitlement records exist.
- **Server-Authoritative Analysis & Pricing Date Trust Model:** `POST /api/workload/analyze` never accepts client-computed cost totals, strips client attempts to backdate `asOfDate` or inflate committed-capacity discounts beyond `20%`, bounds request payloads (`<= 25` workloads), rate-limits clients using `FixedWindowRateLimiter`, and sanitizes unexpected runtime failures without returning stack traces or server secrets.
- **Preview Model Warning Propagation (Implemented in Report Presentation):** `RankedModelCandidate` (`lib/model-selection.ts`) attaches `isPreview`, `warningCode: "preview_model"`, `warning`, and `availabilityNote` alongside `ModelSelectionResult.hasPreviewCandidates`. Both `/workload` (`WorkloadReview`) and `/report/[id]` (`PersistedReportView`) surface preview warnings visibly whenever `allowPreviewModels` yields preview candidates.

## 6. Persistent Reports & Guest Sharing (Milestone D)

- **Database Schema & Immutability (`supabase/migrations/202612170001_create_reports_table.sql`):**
  - Stores `id` (UUID), `schema_version`, `created_at`, `as_of_date`, `catalog_verified_date`, `calculation_engine_version`, `workloads` (`jsonb`), `calculation_options` (`jsonb`), `summary` (`jsonb`), `metadata` (`jsonb`), `share_token_hash`, `management_token_hash`, `share_revoked_at`, and `share_rotated_at`.
  - A `BEFORE UPDATE` trigger (`enforce_reports_immutability`) rejects any mutation of financial snapshot columns or `management_token_hash`, allowing only `share_token_hash`, `share_revoked_at`, and `share_rotated_at` updates.
- **Server-Only Access & RLS:**
  - `public.reports` enables and forces Row Level Security (`force row level security`) and revokes all table privileges from `anon` and `authenticated`.
  - Server handlers (`lib/reports/supabase-admin.ts`, `lib/reports/repository.ts`) connect via `SUPABASE_URL` and server-only `SUPABASE_SERVICE_ROLE_KEY`. Browser components never touch Supabase credentials or read/write `reports` directly.
- **Guest Bearer Sharing Security Model:**
  - `POST /api/reports` validates workloads/options, ignores client totals and `asOfDate`, recalculates deterministically on the server, and generates two independent 256-bit random credentials (`generateShareToken()`, `generateManagementToken()`).
  - Only SHA-256 hex digests (`share_token_hash`, `management_token_hash`) are persisted; raw tokens are returned once on creation (and `shareToken` once on rotation).
  - Every `GET /report/[id]` request requires `?token=...`, is rate-limited via `FixedWindowRateLimiter`, verifies the SHA-256 hash in constant time (`timingSafeEqual`), and returns an identical generic unavailable screen (`not_found`) for unknown IDs, missing tokens, invalid tokens, or revoked tokens so report existence is never leaked.
  - Security headers (`Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, `Cache-Control: private, no-store, max-age=0, must-revalidate`, `X-Content-Type-Options: nosniff`) are applied via `next.config.ts` and route responses, and `app/report/[id]/page.tsx` renders inside `<Suspense>` for compatibility with `cacheComponents: true`.
- **Historical Reproducibility & Revocation Limitations:**
  - Opening `/report/[id]?token=...` validates and renders the stored `PersistedCostReportV1` directly using `features/report/*` presentation components without recalculating against `MODEL_CATALOG` or future scheduled price changes.
  - Because guest creation uses no accounts, revocation and rotation (`POST /api/reports/[id]/share`) require the session `managementToken` issued at creation. If the creator clears or loses that token after closing the browser session, they cannot self-revoke an active bearer link without administrative database intervention.
  - Also note `FixedWindowRateLimiter` remains in-memory per server instance until shared Redis/Postgres rate limiting is provisioned.
