# TokenWise Landing & Product Copy (`LANDING_COPY.md`)

Verbatim record of the implemented marketing and intake copy across TokenWise, together with UX copy rationale and proposed A/B messaging variants for future testing.

---

## 1. Navigation & Global CTAs

- **Brand Title (`lib/constants.ts`):** `TokenWise — LLM Cost Optimizer`
- **Primary Header Links (`components/layout/site-header.tsx`):**
  - `How it works` (`/#how-it-works`)
  - `Benefits` (`/#benefits`)
  - **Primary CTA (on `/` and `/report/[id]`):** `Analyse my AI costs` -> navigates to `/workload`
  - **Contextual Workspace Indicator (on `/workload`, `header-workload-cta.tsx`):** `Workload workspace` (`aria-current="page"` so the sticky header never acts as an unresponsive same-route link)

---

## 2. Hero Section (`features/landing/hero-section.tsx`)

- **Eyebrow Badge:** `TokenWise — LLM Cost Optimizer`
- **Headline (`h1`):**  
  > Ship AI features with **predictable token economics**.
- **Subheadline:**  
  > TokenWise helps engineering teams model LLM workloads, uncover hidden token waste, and identify practical cost optimizations before inference bills scale out of control.
- **CTAs:**
  - Primary: `Analyse my AI costs` (`/workload`)
  - Secondary: `How it works` (`/#how-it-works`)
- **Proof Chips:**
  - `7 LLM providers modeled`
  - `Prompt caching & batch levers`
- **Terminal Preview Card (`tokenwise audit`):**
  - Explicit disclosure badge: `Illustrative Preview`
  - Sections shown: `01 · Workload Detection` (`support-rag-v2`, `250,000 req/mo`), `02 · Model Optimization` (`QUALITY: GOOD ENOUGH`, `openai/gpt-4o` -> `openai/gpt-4o-mini`), `03 · Caching & Routing Analysis` (`prompt_prefix_reuse`, `async_batch_tolerance`), and `Sample Monthly Savings (Illustrative)` (`-$1,420/mo`, `-48%` with `"Example only — configure workloads to model real inputs"`).

---

## 3. How It Works (`features/landing/how-it-works-section.tsx`)

- **Section Heading:** `From raw workload description to clear unit economics`
- **Subtitle:** `Designed around how engineering teams actually scope and review LLM architecture decisions.`
- **Steps:**
  1. `01 · INTAKE` — **Capture your workload:** *"Start with structured volume parameters or describe your AI feature in plain English—such as request frequency, prompt length, and output size."*
  2. `02 · MODELING` — **Model token economics deterministically:** *"TokenWise runs transparent, repeatable calculations across input tokens, output tokens, and prompt-caching assumptions—never guesswork."*
  3. `03 · REPORTING` — **Review & share optimization levers:** *"Inspect model-tiering, caching, and prompt-efficiency trade-offs in a clean breakdown and share the persisted report link with your team."*

---

## 4. Benefits Grid (`features/landing/benefits-section.tsx`)

- **Section Heading:** `Built for engineers who care about cost and clarity`
- **Subtitle:** `Understand where your tokens go before shipping to production or scaling user traffic.`
- **Six Benefit Cards:**
  - `AUDIT` — **Deterministic cost math:** Every projection is computed from explicit token formulas and verifiable assumptions rather than opaque LLM estimates.
  - `SCHEMA` — **Natural-language intake:** Translate plain-English architecture notes into structured workload schemas you can inspect and adjust field by field.
  - `ROUTING` — **Model routing clarity:** Compare flagship reasoning models against fast, lightweight tiers to isolate where quality requires premium spend.
  - `LEVERS` — **Caching & batching impact:** Evaluate how repeated system prompts, RAG context reuse, and async batching change your monthly token profile.
  - `REPORTS` — **Persistent shareable reports:** Save workload audits and generate clean report URLs for engineering reviews, founders, and finance stakeholders.
  - `WORKFLOW` — **Built for real production teams:** Focused workflow without bloated dashboard clutter—get straight from workload sizing to concrete next steps.

---

## 5. Bottom CTA (`features/landing/cta-section.tsx`)

- **Eyebrow:** `Ready for workload intake`
- **Heading:** `Ready to scope your LLM workload?`
- **Body:** `Open the workload intake workspace to configure your models, token volume, and caching assumptions.`
- **Button:** `Analyse my AI costs` (`/workload`)

---

## 6. Workload Intake Copy (`features/workload/workload-workspace.tsx` & `ai-intake-section.tsx`)

- **Page Heading (`h1`):** `Configure your AI workloads`
- **Lead Text:** `Describe your AI workload in plain English using Gemini, or add and configure each workload manually below.`
- **Option A (`AI Intake (Gemini)`):** `Describe your AI workload` — *"Tell us how your application uses AI. TokenWise will extract your workload configuration for review."*
- **Privacy Disclosure:** *"Your description is processed to extract workload information. Review all extracted values before continuing."*
- **Action Buttons:** `Analyse with Gemini` -> `Review workloads` -> `Analyse AI costs` -> `Save & Generate Report`

---

## 7. Copywriting Guardrails & Proposed Experiments *(Not Live Yet)*

- **Honesty Principle Used:** Never claim guaranteed accuracy where caching or routing depends on unmeasured assumptions; label the hero terminal preview explicitly as illustrative.
- **Proposed Future Hero Headline Test:** Compare current *"Ship AI features with predictable token economics."* against a concrete lever-focused variant (*"Model LLM routing, caching & batch savings before your bill spikes."*).
