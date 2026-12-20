# TokenWise Metrics & Instrumentation Plan (`METRICS.md`)

> **Honest Current State:** **No production user analytics, conversion telemetry, session recordings, or user counts are currently collected.** Third-party analytics scripts were intentionally omitted from [app/layout.tsx](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/app/layout.tsx) and `/report/[id]` so private bearer sharing URLs (`?token=...`) can never leak via browser referrers or analytics beacons (`Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`).
>
> Section 1 records **verifiable engineering & codebase metrics** measured directly in this repository; Sections 2–4 define **proposed product metrics and instrumentation** for post-MVP rollout.

---

## 1. Measured Engineering & Product Verification Metrics (Current)

| Metric | Observed Value | Source |
| :--- | :--- | :--- |
| **Automated Test Suites** | `11` test files, **`113/113` passing tests** | `npm run test` (`tests/*.test.{ts,tsx}`) |
| **Static Type & Lint Checks** | `0` TypeScript errors, `0` ESLint errors | `npm run typecheck`, `npm run lint` |
| **Supported Providers / Catalog Models** | `7` providers, **`42` catalog models** (`6` curated frontier) | [lib/model-catalog.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/model-catalog.ts) |
| **Task Categories & Optimization Levers** | `6` task types, `5` sequential levers (no double counting) | [lib/cost-engine/](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/cost-engine/levers.ts) |
| **AI Intake Guardrail Ceiling** | `50` requests/day, `$5.00/day` (`500` cents), `5 req/min` IP burst | [lib/ai/budget-guard.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/ai/budget-guard.ts) |
| **Live Production Traffic / Active Users** | **Unmeasured / 0 tracked** (no analytics deployed) | Intentionally excluded for link privacy |

---

## 2. Proposed North-Star Metric *(Hypothesis)*

- **Candidate North-Star:** **Weekly Validated Reports Shared (`reports_created_and_opened_by_second_session`)**
  - **Why:** A user clicking *Analyse AI costs* only tests a calculator; clicking *Save & Generate Report* and sharing `/report/[id]?token=...` with a stakeholder signals real architectural decision utility.

---

## 3. Proposed Privacy-Preserving Funnel Metrics

All proposed server-side counters must **strip raw report tokens, share URLs, and prompt contents** before recording aggregate daily counts:

| Funnel Stage | Proposed Event | What It Measures | Failure Signal to Watch |
| :--- | :--- | :--- | :--- |
| **1. Visit -> Intake** | Landing CTA click (`/workload`) | Top-of-funnel clarity | High bounce before entering `/workload` |
| **2. Intake Mode Split** | `ai_parse_requested` vs. `manual_review_clicked` | Preference for Gemini plain-English intake vs. manual entry | High `ai_parse` error/fallback rate (`503`/`502`/`429`) |
| **3. AI Extraction Quality** | `ai_workloads_confirmed` + missing field rate | How often extracted drafts actually convert into workspace workloads | Users canceling `ExtractedWorkloadReview` without adding |
| **4. Calculation Engagement** | `analysis_completed` (`POST /api/workload/analyze` `200`) | Users reaching actionable 5-lever breakdowns | Frequent validation errors or `pricing_unavailable` portfolios |
| **5. Persistence & Sharing** | `report_saved` (`POST /api/reports` `201`) + anonymized `report_viewed` | Decision-grade value & stakeholder sharing | High copy-link clicks without follow-up views |

---

## 4. Operational Guardrail Telemetry (Already Logging Safely Server-Side)

- `[TokenWise:reports]` logs structured `{ operation, code, status }` to server stderr for Supabase failures (`reports.insert`, `reports.select`, `reports.revoke`, `reports.rotate`, `ai_budget.reserve`) without leaking URLs, keys, or report contents.
- `public.ai_daily_usage` records aggregate daily UTC `request_count` and `estimated_spend_cents` inside Supabase for operator spend auditing.
