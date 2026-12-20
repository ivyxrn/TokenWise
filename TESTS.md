# TokenWise Test Suite Documentation

All automated tests run via **Vitest** (`npm run test`) without making live external API calls.

---

## Test Files

### 1. [`tests/architecture.test.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/architecture.test.ts)
- Route helpers and site configuration constants (`ROUTES`, `SITE_CONFIG`).
- Optional environment variable parsing (`parseEnv`) when external secrets are unset.
- Backward-compatible `workloadInputSchema` validation.

### 2. [`tests/workload.test.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/workload.test.ts)
- **Provider catalog:** Verifies all 7 supported providers and representative models.
- **Manual workload Zod validation:**
  - Valid workload data passes validation.
  - Missing or whitespace workload name fails validation.
  - Zero and negative monthly request volumes fail validation.
  - Negative input/output token counts fail validation.
  - Percentages `< 0` or `> 100` fail validation.
  - Provider-model mismatch fails validation.
  - Multiple independent workloads validate cleanly in `workloadCollectionSchema`.
- **Browser `localStorage` persistence:**
  - Save, restore, and clear operations preserve multiple workloads and active selection.
  - Malformed JSON or outdated payload versions are safely ignored without crashing.

### 3. [`tests/workload-parse.test.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/workload-parse.test.ts)
All Gemini calls are mocked via an injectable `GeminiInteractionsClient` stub—no live Gemini API calls are executed.
- **Valid extraction:** Single valid workload extraction passes Zod validation with `"provided"` provenance.
- **Provenance & anti-fabrication:** Inferred values (`"inferred"`) and missing fields (`value: null, provenance: "missing"`) are preserved accurately without fabricating numbers.
- **Unresolved model handling:** Unknown models preserve `unresolvedModelName` with `model: null` rather than silently substituting another model.
- **Multiple extracted workloads:** Multi-feature descriptions return and validate multiple workload objects cleanly.
- **Schema rejection cases:**
  - Missing required extraction fields are rejected by Zod.
  - Invalid `provider` or `taskType` values are rejected by Zod.
  - Invalid numerical values (negative tokens, zero requests, percentages > 100) are rejected by Zod.
  - Provenance mismatch (e.g. `"missing"` with non-null value, or `"provided"` with `null`) is rejected by Zod.
  - Invalid JSON or empty Gemini response throws `WorkloadParseError` (`INVALID_AI_RESPONSE`) and maps to HTTP `502` with graceful fallback copy.
- **API route (`POST /api/workload/parse`) & security:**
  - Empty description and > 4,000-character descriptions are rejected with HTTP `400`.
  - Upstream Gemini rate limits, timeouts, and network errors return sanitized fallback errors (`429`, `504`, `502`) without leaking API keys or stack traces.
  - Rate limiter enforces per-client caps and ignores untrusted `X-Forwarded-For` headers when `trustProxyHeaders` is `false`.
  - Production `UnconfiguredDurableBudgetGuard` fails safely with HTTP `503` rather than pretending an in-memory counter enforces a `$5/day` cap.
  - `SupabaseDurableBudgetGuard` (`reserve_ai_daily_budget` RPC) persists counts across separate serverless guard instances, prevents concurrent `Promise.all` bursts from bypassing daily request or `$5.00/day` (`500`-cent) limits, computes conservative catalog-based worst-case request cost cents (`estimateMaxGeminiRequestCostCents`), and fails closed (`503 BUDGET_GUARD_UNAVAILABLE`) with sanitized code/status-only logs when the DB is unreachable (mocked Supabase RPC client in unit tests; live PostgreSQL `FOR UPDATE` concurrency requires running migration `202612200002_create_ai_daily_usage.sql` in Supabase).
- **Draft conversion:** Confirmed extracted items convert cleanly to `WorkloadDraft` while preserving missing values as empty strings.

### 4. [`tests/model-catalog.test.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/model-catalog.test.ts)
- **Provider category coverage:** All 7 required providers (5 proprietary + 2 open-weight hosts) are represented.
- **Model tiers:** Every provider has flagship, mid-tier, and smallest models where officially available (explicitly documenting DeepSeek's 2-tier API lineup).
- **Unique IDs & metadata:** Globally unique model IDs, `USD` / `per_million_tokens` units, official HTTPS pricing URLs, and ISO verification dates.
- **Non-negative & null-safe pricing:** Rejects negative prices and ensures missing/retired/enterprise-only pricing is `null`.
- **Unsupported feature safety:** Ensures unsupported caching and batch features stay `null` (`supported: false`) and Together AI standard-rate batch models are not mislabeled as `$0` or `50%` off.

### 5. [`tests/model-selection.test.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/model-selection.test.ts)
- **Frontier eligibility:** Verifies `gpt-4.1` and `frontierEligible: false` models never qualify for `Must stay frontier`, and that `Must stay frontier` returns `no_eligible_model` without falling back when none exist.
- **Availability filtering:** Verifies `preview` is excluded by default (allowed with warning when `allowPreview: true`), `deprecated`/`retired` are always excluded, and `enterprise-only` requires explicit opt-in and access.
- **Quality-tier priority & suitability guardrails:** Verifies `Good enough is fine` preference order (`mid-tier optimal` → `mid-tier capable` → `smallest optimal` → `smallest capable`), deterministic `model.id` tie-breaking, missing/`null`/incomplete pricing exclusion from `cheapest-that-works`, and strict separation between baseline non-frontier models and `Must stay frontier`.

### 6. [`tests/cost-engine.test.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/cost-engine.test.ts)
- **Standard & cached pricing:** Exact monthly USD math for standard (`gpt-4.1`), implicit cached input (`deepseek-v4-pro`), and explicit write-fee caching (`claude-sonnet-5-5`).
- **Missing cache assumption safety:** Marks explicit write/storage caching scenarios (`gpt-6.3-astra`, `gemini-3.8-flash`) as `incomplete_assumptions` (`savingsUsd: 0`, `isGuaranteed: false`) when required assumptions are omitted.
- **Long-context & context-window cliffs:** Enforces `272,000` (`gpt-6.3-astra`) and `100,000` (`claude-haiku-5-5`) long-context pricing thresholds and excludes candidates whose `contextWindowTokens` cannot fit `avgInputTokens + avgOutputTokens`.
- **Batch & stacking behaviour:** Verifies 50% batch rates (`gpt-6.2-sol`), 0% Together AI batch endpoints (`moonshotai/Kimi-K3.1-Pro`), unsupported DeepSeek batch (`deepseek-flash`), Groq non-stacking (`openai/gpt-oss-120b`), and Anthropic stacking (`claude-sonnet-5-5`).
- **Scheduled transitions & missing pricing:** Enforces explicit `asOfDate` in production (warning on non-production fallback), applies structured `asOfDate` transitions (`gemini-3.8-flash` on `2027-01-01`), prevents long-context tiers from masking incomplete scheduled changes, and preserves `null` baseline/explanation amounts (`gemini-2.5-pro`, `llama-3.1-8b-instant`) without `$0` coercion.
- **Context overflow & frontier compliance:** Prevents falling back to context-overflowing baseline models (`no_eligible_model` with `optimizedMonthlyCostUsd: null`) and classifies cost-increasing `must-stay-frontier` moves as `"compliance_upgrade"`.
- **Non-double-counting pipeline & multi-line aggregation:** Verifies proportional allocation of global cache assumptions across routed explicit-cache models, preservation of fixed cache storage fees under non-stacking batch, asymmetric component-wise stacked batch without discounting storage, independent hand-calculated 5-lever dollar assertions, and unrounded multi-workload portfolio summation.

### 7. [`tests/workload-analyze.test.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/workload-analyze.test.ts)
- **Server analysis endpoint (`POST /api/workload/analyze`):** Verifies valid `WorkloadConfig[]` + options execution, HTTP `400` rejection for invalid workloads/oversized arrays/negative cache writes/out-of-range routing `%`/bad `asOfDate`/unknown fields, HTTP `429` rate limiting, and sanitized HTTP `500` error handling.
- **Trust & spoofing prevention:** Verifies server UTC `asOfDate` overrides client-supplied dates and client-supplied `verifiedEntitlement` / `hasAccess` hints fail closed without admitting `enterprise-only` models.
- **Null preservation & snapshot contract:** Verifies `null` preservation across HTTP serialization (`pricing_unavailable`, `no_eligible_model`), `PersistedCostReportV1` snapshot construction, and `formatUsdOrNull` / `formatPercentOrNull` (`null` → `"Unavailable"`, sub-cent precision).

### 8. [`tests/report-components.test.tsx`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/report-components.test.tsx)
- **Presentation component rendering (`renderToStaticMarkup`):** Verifies `PortfolioKpiCards`, `LeverBreakdownCard`, `PortfolioComparisonTable`, `WorkloadAnalysisCard`, `TopCandidatesPanel`, `CostComparisonChart` (`buildCostComparisonChartData`), and `AssumptionsWarningsPanel` across normal priced, partially unpriced, completely unpriced, `no_eligible_model`, `compliance_upgrade`, incomplete explicit-cache assumptions, and preview-candidate scenarios without calling APIs or coercing `null` to `$0.00`.

### 9. [`tests/workload-review-integration.test.tsx`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/workload-review-integration.test.tsx)
- **Workload review & API client integration:** Verifies `parseCalculationOptionsDraft`, mocked `POST /api/workload/analyze` submission of routing/cache assumptions, HTTP `429`/`400`/`500`/network/malformed-response error handling, stale-result invalidation on workload edits or option changes, null-safe `WorkloadReview` results rendering, and regression safety of `WorkloadWorkspace` (manual + AI intake).

### 10. [`tests/reports.test.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/reports.test.ts)
- **Tokens, repository & route handlers (mocked/in-memory persistence):** Verifies 256-bit `generateShareToken` / `generateManagementToken` generation and constant-time SHA-256 verification, server-only `SUPABASE_SERVICE_ROLE_KEY` config parsing, strict `SUPABASE_URL` root-URL validation (rejecting `/rest/v1/`), safe error-code/HTTP-status-only logging on Supabase failures (never logging URLs, keys, or payloads), `POST /api/reports` server recalculation (ignoring spoofed client totals & `asOfDate`, persisting only hashed tokens, setting `Referrer-Policy` / `X-Robots-Tag` / `Cache-Control` headers), guest rejection on missing/invalid/wrong-ID/revoked tokens, `POST /api/reports/[id]/share` revocation & rotation invalidating previous links without leaking existence, rate limiting across creation/management/reads, corrupt snapshot detection, historical snapshot preservation across `2026-12-17` -> `2027-02-01` & retired/removed catalog models, sanitized Supabase/database `500`/`503` errors, and client create/share helpers.
- *Note:* Automated tests exercise in-memory `ReportsRepository` and mocked `SupabaseClient` adapters rather than hitting a live Supabase PostgreSQL instance.

### 11. [`tests/report-page.test.tsx`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/tests/report-page.test.tsx)
- **Persisted report page, Save UI & credential isolation (`renderToStaticMarkup`):** Verifies `PersistedReportView` snapshot rendering and guest-link disclosure, null/unavailable cost rendering without `$0.00` coercion, generic non-leaking `ReportUnavailableView` states (`not_found`, `corrupt_snapshot`, `rate_limited`), `SaveReportPanel` manual-save CTA rendering, `HeaderWorkloadCta` behavior on `/` vs. `/workload`, `scroll-mt-20` on the manual workload section, and static verification that no `"use client"` file references `SUPABASE_SERVICE_ROLE_KEY`, `supabase-admin`, or `@/lib/env`.
