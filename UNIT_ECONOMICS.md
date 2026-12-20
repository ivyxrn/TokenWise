# TokenWise Unit Economics (`UNIT_ECONOMICS.md`)

> **Transparency Notice:** TokenWise currently has **no paid users, subscriptions, or Stripe billing integration** in the MVP. Section 1 documents **measured/computed server cost ceilings from the actual codebase**, while Sections 2 and 3 present **explicitly labeled illustrative unit-economics assumptions** for evaluating sustainability and potential future pricing.

---

## 1. Verified Marginal Cost of Running TokenWise Today

TokenWise separates expensive LLM calls from free deterministic calculations:

| Operation | Endpoint | Variable Compute / API Cost | Enforcement in Code |
| :--- | :--- | :--- | :--- |
| **Landing & Report Views** | `/`, `/report/[id]` | Next.js SSR + Supabase row read (`~0` variable cost on Free/Pro tier) | `next.config.ts` private caching headers + `REPORT_READ_RATE_LIMIT_PER_MIN=30` |
| **Deterministic Cost Analysis** | `POST /api/workload/analyze` | **$0.00 LLM API cost** (pure TypeScript math in `lib/cost-engine/`) | Bounded to `<= 25` workloads; `20 req/min` per-IP limit |
| **Report Persistence** | `POST /api/reports` | **$0.00 LLM API cost** + 1 small JSONB row insert in Supabase `public.reports` | Bounded payload + `REPORT_CREATE_RATE_LIMIT_PER_MIN=10` |
| **Plain-English AI Intake** | `POST /api/workload/parse` | **Up to `4 cents ($0.04)` ceiling per request** on default `gemini-4-hydrogen` | `AI_INTAKE_DAILY_LIMIT=50` & `AI_INTAKE_DAILY_BUDGET_CENTS=500` (`$5.00/day`) atomic Supabase lock |

### Exact AI Cost Ceiling Math (`lib/ai/budget-guard.ts`)

`estimateMaxGeminiRequestCostCents("gemini-4-hydrogen")` computes worst-case token spend per request using verified catalog prices (`$1.50 / 1M` input, `$7.50 / 1M` output in [lib/model-catalog.ts](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/model-catalog.ts)):

```text
Input ceiling  = 2,500 tokens (4,000-char user cap + system prompt/schema)
Output ceiling = 4,096 tokens (max_output_tokens in gemini-workload-parser.ts)

Max USD / req  = (2,500 / 1,000,000) * $1.50 + (4,096 / 1,000,000) * $7.50
               = $0.00375 + $0.03072
               = $0.03447 -> rounded up conservatively to $0.04 (4 cents)
```

- **Typical Extraction Cost *(Estimate)*:** For an average 500-token prompt and 400-token JSON extraction output on `gemini-4-hydrogen`, actual API cost is `~$0.00375` (~0.38 cents), roughly 10× below the conservative `4`-cent pre-reservation ceiling.
- **Maximum Daily Exposure (Hard-Capped in Postgres):**
  - Default `AI_INTAKE_DAILY_LIMIT=50` -> worst-case `50 * $0.03447 = $1.72/day` (reserved ledger: `$2.00/day`).
  - Maximum allowed even if `AI_INTAKE_DAILY_LIMIT` is increased -> `AI_INTAKE_DAILY_BUDGET_CENTS=500` (`$5.00/day` / `<= $150/month` ceiling).

---

## 2. Hosting & Infrastructure Baseline *(Assumptions)*

| Component | Current MVP Tier | Estimated Monthly Fixed Cost (Illustrative) |
| :--- | :--- | :--- |
| **Vercel Hosting** | Hobby / Early Pro | `$0` (Hobby) to `$20/mo` (Pro) |
| **Supabase Postgres** | Free Tier (`<= 500 MB` DB) | `$0/mo` (`public.reports` + `ai_daily_usage` rows are ~15–40 KB each; 500 MB holds ~12,000+ reports) |
| **Gemini API (`POST /api/workload/parse`)** | Pay-as-you-go (`$5/day` cap) | `$0 – $150/mo` ceiling (`~$5 – $25/mo` at moderate demo traffic) |

---

## 3. Proposed Future Paid Tier Economics *(Illustrative Model Only)*

> **Not Implemented:** No billing or paid plans exist yet. Below is an illustrative unit-economics check for a hypothetical `$19/month` Team/Pro workspace plan.

- **Hypothetical ARPU:** `$19.00 / workspace / month`
- **Illustrative Monthly Cost per Active Paid Workspace:**
  - `30` Gemini workload extractions/month × `$0.01` est. average = `$0.30`
  - `20` deterministic report saves & share-link views = `~$0.05` amortized DB/compute
  - Payment processing fee (~`2.9% + $0.30`) = `~$0.85`
  - **Estimated Variable COGS / Paid User:** `~$1.20 / month`
- **Illustrative Gross Margin:** `($19.00 - $1.20) / $19.00` = **`~93.7%`** (before fixed Vercel/Supabase base plans and free-tier guest traffic subsidies).
- **Free-Tier Subsidy Ratio Assumption:** If free guest AI intake averages `$0.004` per visitor description and `1` paid seat (`~$17.80` gross profit/mo) covers ~`4,450` guest parses or `~890` full-cost `2`-cent parses, the deterministic calculation architecture keeps free-user acquisition costs very low as long as `reserve_ai_daily_budget` prevents abuse spikes.
