# TokenWise Go-To-Market Plan (`GTM.md`)

> **Status Disclaimer:** TokenWise is an early-stage MVP completed for the Credex Web Development Intern take-home assignment. **No marketing campaigns, paid acquisition, or customer outreach have been executed yet.** Everything below is a **proposed go-to-market plan and set of testable hypotheses**.

---

## 1. Ideal Customer Profile (Hypothesis)

### Primary Segment (Wedge)
- **Role:** Full-stack / AI Product Engineers, Tech Leads, and Founding Engineers at seed-to-Series-A startups running 1–10 LLM workflows in production.
- **Pain Point:** Guessing token costs in spreadsheets or discovering surprise monthly API bills after launching RAG, support bots, classification pipelines, or coding assistants—without knowing whether model downgrades, prompt caching, batching, or routing would meaningfully help.
- **Why TokenWise Fits:** Zero-signup friction (`/workload` works immediately with `localStorage` drafts), plain-English Gemini extraction with field provenance, and immutable guest share links (`/report/[id]?token=...`) built for sharing cost audits in engineering Slack channels or founder reviews.

### Secondary Segment
- **Role:** Engineering Managers, Technical Founders, and FinOps Reviewers evaluating pre-ship architecture trade-offs (`Must stay frontier` vs. `Good enough is fine` vs. `Cheapest that works`).

---

## 2. Core Positioning & Differentiation

- **Problem with Existing Alternatives:**
  - *Single-provider calculators* lock teams into one vendor and ignore cross-provider options or quality constraints.
  - *Observability/gateway proxies* require SDK swaps, API-key proxying, and production traffic before showing optimization potential.
- **TokenWise Wedge:** *"Pre-integration deterministic cost modeling + plain-English intake + zero-account shareable audit reports."*
  - Auditable math across 42 catalog models from 7 providers (`PRICING_SOURCES.md`), keeping assumptions (`20%/80%` routing split, `20%` committed capacity, explicit cache TTL writes) transparent instead of hiding estimates behind black-box averages.

---

## 3. Proposed Acquisition Channels & Launch Experiments

| Phase | Channel (Proposed) | Concrete Artifact / Motion | Hypothesis to Validate |
| :--- | :--- | :--- | :--- |
| **Week 1–2** | **Direct Developer Communities** (Show HN, IndieHackers, r/LocalLLaMA, AI engineering Discords) | Launch post featuring an interactive guest report link for a realistic multi-workload stack (e.g., Support Chatbot + Ticket Triage + RAG Q&A). | Engineers click through shared `/report/[id]` links and run their own stack on `/workload` when zero login is required. |
| **Week 2–4** | **Technical Content & Pricing Teardowns** | Publish transparent comparison breakdowns using verified `MODEL_CATALOG` data (e.g., *"When 5-minute vs. 1-hour Prompt Caching actually saves money — and when write fees lose money"*). | Bottom-of-funnel developers searching caching/batch math convert to `/workload` calculators. |
| **Week 3–6** | **Shareable-Report Viral Loop** | Engineers export `/report/[id]?token=...` to founders/finance reviewers -> reviewers see `"Run new analysis"` CTA (`persisted-report-view.tsx`). | Shared reports generate secondary organic sessions within the same engineering organization. |
| **Future** | **CI / Architecture PR Sizing** *(Post-MVP)* | GitHub Action or CLI importing `analyzeWorkloadPortfolio` to catch expensive prompt-size regressions before merge. | Teams want deterministic cost checks in PR reviews before moving to paid team workspaces. |

---

## 4. Proposed Free-to-Paid Conversion Path *(Post-MVP Hypothesis)*

Currently, TokenWise has **no user accounts, authentication, or billing**. If discovery interviews confirm recurring demand:
- **Free Guest Tier (Current MVP):** Manual + AI-assisted workload sizing, deterministic 5-lever report generation, private guest sharing links (capped at `50` AI extractions/day & `$5.00/day` global guardrail).
- **Proposed Team / Pro Tier (Future):** Saved versioned workspaces across team members, live provider usage CSV/OpenTelemetry import (replacing assumed 20/80 routing splits with observed ratios), scheduled price-change alerts, and organization-scoped report revocation dashboards.
