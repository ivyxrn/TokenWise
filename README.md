# TokenWise — LLM Cost Optimizer

**TokenWise** is a developer-focused SaaS web application that helps engineering and product teams model Large Language Model (LLM) workloads, run deterministic multi-lever cost calculations across verified provider pricing, and generate immutable, private shareable optimization reports.

---

## Implemented Features

1. **Developer-Focused Landing Experience (`/`)**
   - Dark-navy & teal technical design with an illustrative terminal audit preview, workflow overview, and direct navigation to `/workload`.
2. **Dual-Mode Workload Intake (`/workload`)**
   - **Plain-English AI Intake (`POST /api/workload/parse`):** Server-side Google Gemini extraction (`@google/genai`) producing structured JSON with field-level provenance (`provided`, `inferred`, `missing`), unresolved model tracking, and editable review before adding to your workspace. Protected by per-IP rate limiting and a durable atomic Supabase daily spend/request ledger (`reserve_ai_daily_budget`).
   - **Manual Multi-Workload Builder:** Configure multiple independent workloads (`OpenAI`, `Anthropic`, `Google Gemini`, `Mistral`, `DeepSeek`, `Groq`, `Together AI`), task types (`Chat`, `Classification / Extraction`, `Summarisation`, `Code Generation`, `RAG / Q&A`, `Agentic / Multi-step`), quality requirements (`Must stay frontier`, `Good enough is fine`, `Cheapest that works`), repeated-prefix %, and 24-hour batchable %, persisted locally in browser `localStorage`.
3. **Verified Model & Pricing Catalogue (`lib/model-catalog.ts`)**
   - **42 models across 7 providers** verified against official provider pricing docs (`PRICING_SOURCES.md`), including long-context thresholds, explicit TTL cache write/storage rates, scheduled price changes, availability filtering, and explicit `frontierEligible` designations (`MODEL_TIERS.md`).
4. **Deterministic 5-Lever Cost Calculation Engine (`POST /api/workload/analyze`)**
   - Computes baseline spend, standalone lever scenarios (`isAdditive: false`), and sequential non-double-counting combined savings (`Downgrade -> Model Routing -> Prompt Caching -> Batch Processing -> Committed Capacity`, `isAdditive: true`) with zero LLM math, strict null preservation (`"Unavailable"`, never `$0.00`), context-window enforcement, and explicit assumption disclosures.
5. **Interactive Results Dashboard & Recharts Visualisation (`features/report/`)**
   - Displays Portfolio KPIs, Recharts baseline vs. optimized spend chart, sequential lever breakdown, portfolio comparison table, top 3 model candidates per workload, and visible warnings/assumptions.
6. **Immutable Persistent Reports & Secure Guest Sharing (`POST /api/reports`, `/report/[id]`)**
   - Saves server-recalculated `PersistedCostReportV1` snapshots in Supabase (`public.reports`) with `force row level security` and a `BEFORE UPDATE` immutability trigger.
   - Issues 256-bit cryptographic share and management tokens (stored strictly as SHA-256 hashes), supports instant share-link revocation and rotation (`POST /api/reports/[id]/share`), enforces `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex, nofollow`, and renders historical reports verbatim without recalculating against later catalogue changes.

---

## Technology Stack

- **Framework:** Next.js `16.5.3` (App Router, `cacheComponents: true`)
- **Language:** TypeScript (strict mode)
- **Styling & UI:** Tailwind CSS v4, `shadcn/ui` (`@base-ui/react`), Lucide React
- **Validation:** Zod `^4.6.7`
- **AI Extraction:** `@google/genai` (server-side only)
- **Database & Durable Guardrails:** Supabase PostgreSQL (`@supabase/supabase-js`)
- **Visualisation:** Recharts
- **Testing:** Vitest (`vitest run`)

---

## Local Setup & Installation

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   Copy `.env.example` to `.env.local` and supply your server-only credentials (never prefix secrets with `NEXT_PUBLIC_`):

   ```bash
   cp .env.example .env.local
   ```

   Required for full AI intake & report persistence:
   - `GEMINI_API_KEY` — Google Gemini API key (server-side only)
   - `SUPABASE_URL` — Root Supabase project URL (`https://<project-ref>.supabase.co`, **without** `/rest/v1/`)
   - `SUPABASE_SERVICE_ROLE_KEY` — Server-only Supabase secret/service-role key

   Optional overrides (defaults shown in `.env.example`):
   - `GEMINI_MODEL=gemini-4-hydrogen`
   - `AI_INTAKE_RATE_LIMIT_PER_MIN=5`
   - `AI_INTAKE_DAILY_LIMIT=50`
   - `AI_INTAKE_DAILY_BUDGET_CENTS=500`
   - `REPORT_CREATE_RATE_LIMIT_PER_MIN=10`
   - `REPORT_READ_RATE_LIMIT_PER_MIN=30`
   - `TRUSTED_PROXY_HEADERS=false` (set `"true"` behind trusted proxies such as Vercel)

3. **Apply Supabase SQL migrations (in order):**
   - [202612170001_create_reports_table.sql](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/supabase/migrations/202612170001_create_reports_table.sql)
   - [202612200001_grant_service_role_reports.sql](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/supabase/migrations/202612200001_grant_service_role_reports.sql)
   - [202612200002_create_ai_daily_usage.sql](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/supabase/migrations/202612200002_create_ai_daily_usage.sql)

   See [supabase/README.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/supabase/README.md) for CLI and SQL Editor instructions.

4. **Run the development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

---

## Verification Scripts

```bash
npm run test        # Vitest suite (11 test files, 113 tests)
npm run typecheck   # TypeScript strict check (tsc --noEmit)
npm run lint        # ESLint check
npx next build --webpack  # Production build
```

---

## Project Documentation

| Document | Purpose |
| :--- | :--- |
| [BUILD_LOG.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/BUILD_LOG.md) | Complete chronological engineering build log, decisions, bugs, and fixes |
| [ARCHITECTURE.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/ARCHITECTURE.md) | Module structure, data flows, trust boundaries, and security model |
| [PRICING_SOURCES.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/PRICING_SOURCES.md) | Official provider pricing sources verified on `2026-12-17` |
| [MODEL_TIERS.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/MODEL_TIERS.md) | Model suitability matrix, `frontierEligible` policy, and tier selection rules |
| [PROMPTS.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/PROMPTS.md) | System/user prompt specification and provenance invariants |
| [TESTS.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/TESTS.md) | Automated test suite coverage and mock boundaries |
| [DEVLOG.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/DEVLOG.md) | Session-by-session development journal |
| [RETRO.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/RETRO.md) | Engineering retrospective and remaining technical debt |
| [GTM.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/GTM.md) | Proposed go-to-market strategy and positioning hypotheses |
| [UNIT_ECONOMICS.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/UNIT_ECONOMICS.md) | Verified API cost ceilings (`$0.04`/parse cap) and illustrative SaaS economics |
| [CUSTOMER_CONVERSATIONS.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/CUSTOMER_CONVERSATIONS.md) | Unvalidated product assumptions & proposed user discovery interview script |
| [LANDING_COPY.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/LANDING_COPY.md) | Verbatim implemented landing/intake copy and copy guardrails |
| [METRICS.md](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/METRICS.md) | Measured codebase metrics & privacy-preserving analytics plan |
