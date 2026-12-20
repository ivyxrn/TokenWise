# TokenWise — Engineering & Assignment Retrospective (`RETRO.md`)

An honest reflection on what worked well, friction encountered, and remaining technical trade-offs across the TokenWise build.

---

## 1. What Went Well

- **Milestone-Driven Architecture & Audit Loops:** Separating Model Catalogue -> Selection Policy -> Deterministic Cost Engine -> Server Calculation Boundary -> Presentation Components -> Persistence kept calculation math 100% pure and independently testable (`tests/cost-engine.test.ts` and `tests/model-selection.test.ts`) before touching React UI or Supabase.
- **Strict Null & Provenance Semantics:** Refusing to coerce `null` prices to `$0.00` or `"missing"` Gemini extraction fields to guessed numbers prevented subtle financial misinformation across both AI intake and unpriced/enterprise-only workloads.
- **Fail-Closed Security Posture:**
  - Leaving `UnconfiguredDurableBudgetGuard` fail-closed until PostgreSQL row-locked spend tracking existed prevented deploying an unsafe in-memory counter under Vercel serverless concurrency.
  - Separating 256-bit guest `shareToken` and `managementToken` hashes (`SHA-256` + `timingSafeEqual`) enabled zero-login report sharing and revocation without exposing report existence on bad tokens.
- **Automated Regression Coverage:** Catching schema drift (`RankedModelCandidate` vs. `persistedCandidateModelSchema`) and mathematical corner cases (`byRoutingRole` cache sharing, fixed storage fees under non-stacking batch) immediately in Vitest (`113` tests) saved significant manual debugging later.

---

## 2. What Was Harder / Unexpected Friction

- **Supabase `SUPABASE_URL` & `service_role` Privilege Trap:**
  - Appending `/rest/v1/` to `SUPABASE_URL` caused `supabase-js` to double the path (`PGRST125`), and our initial `reports` migration revoked `anon`/`authenticated` without realizing PostgreSQL `GRANT SELECT, INSERT, UPDATE ... TO service_role` was also required (`42501 permission denied`). Because `insertReport` initially masked the DB error without even logging `error.code` or HTTP status, troubleshooting took an extra diagnostic pass.
- **Next.js 16 `cacheComponents: true` Constraints:**
  - Reading `usePathname()` inside `HeaderWorkloadCta` in `RootLayout` broke static prerendering of `/report/[id]` until wrapped in `<Suspense>`, and `app/report/[id]/page.tsx` required explicit `<Suspense>` boundaries around async `params`, `searchParams`, and `headers()`.
- **Multi-Lever Non-Double-Counting Edge Cases:**
  - Getting sequential optimization right across heterogeneous providers (explicit TTL writes + hourly storage on Anthropic/OpenAI/Gemini vs. implicit caching on DeepSeek vs. 0% batch on Together AI vs. non-stacking batch on Groq/OpenAI) required two full audit passes to eliminate fixed-fee proration bugs and context-window fallbacks.
- **Local Tooling Constraints (Windows Sandbox + Chrome DevTools):**
  - Parallel webpack prerendering intermittently triggered transient Windows `EPERM` `mkdir` errors inside `.next/`, sandbox network isolation blocked direct `git push` / live Supabase CLI checks without host approval, and automated Chrome DevTools E2E verification could not connect locally because `DevToolsActivePort` remote debugging was not active in the user's running browser.

---

## 3. Known Limitations & Technical Debt

| Area | Current State | Future Improvement Needed |
| :--- | :--- | :--- |
| **Per-IP Burst Rate Limiting** | `FixedWindowRateLimiter` (`rate-limit.ts`) is in-memory per serverless instance (`5/min` intake, `20/min` analyze, `10/min` report create). | Move short-window burst throttling to Upstash Redis or a lightweight Supabase/PostgreSQL token bucket if abuse traffic warrants cross-instance burst enforcement. |
| **Guest Link Management (`managementToken`)** | Held only in the creator's active browser session after clicking *Save & Generate Report*; lost on full page reload or tab close. | Add optional magic-link / Supabase Auth workspace ownership or optional `localStorage` opt-in backup (with clear XSS/shared-device warning). |
| **Durable Budget Reconciliation** | Reserves conservative worst-case cost cents (`estimateMaxGeminiRequestCostCents`) pre-call (`4c` on `gemini-4-hydrogen`); does not refund unused output-token delta post-call. | Optional post-call RPC adjustment using `@google/genai` `usage_metadata` if maximizing daily throughput near the `$5/day` ceiling becomes important. |
| **Live Postgres Concurrency Testing** | Automated `tests/workload-parse.test.ts` proves concurrency with a serialized RPC test double; live `FOR UPDATE` locking is verified by SQL design rather than live integration tests in CI. | Add an optional CI/staging integration test job targeting an ephemeral Supabase/Postgres instance. |
| **Pricing Verification Drift** | `MODEL_CATALOG` (`42` models across `7` providers) was manually verified on `2026-12-17`. | Establish a scheduled verification script / changelog workflow to audit provider pricing pages and append `scheduledChanges` cleanly. |
| **Unused Legacy File** | `features/report/report-placeholder.tsx` remains unused after `/report/[id]` was wired to `PersistedReportView`. | Safe to delete in a cleanup commit. |

---

## 4. What I Would Do Differently Next Time

1. **Log `{ operation, code, status }` from Day 1** on every external adapter (`Supabase`, `Gemini`) — sanitized structured error codes eliminate blind `500`s immediately.
2. **Validate Env Variable Formats (Root URLs, Prefixes) Early** in `lib/env.ts` so misconfigured `/rest/v1/` suffixes fail explicitly rather than producing downstream PostgREST `404`s.
3. **Include Explicit `service_role` Grants in Initial SQL Migrations** whenever creating RLS-locked server-only tables on Supabase.
