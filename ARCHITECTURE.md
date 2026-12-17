# TokenWise Architecture (Initial Draft)

> This document outlines the planned system architecture established during project initialization. It will evolve as the MVP modules are implemented.

## 1. Proposed System Architecture

TokenWise follows a modular **Next.js App Router** architecture combining React Server Components for initial page rendering and route entrypoints, server-side API/action boundaries for external AI and database calls, and a pure deterministic TypeScript calculation core.

```text
app/                  -> Route entrypoints (/, /workload, /report/[id]) & layouts
components/           -> Shared brand, layout, and shadcn/ui primitives
features/             -> Domain-aligned UI and feature modules (landing, workload, report)
lib/                  -> Environment parsing, constants, and shared utilities
types/                -> Strict TypeScript & Zod domain contracts
tests/                -> Vitest unit and architecture tests
public/               -> Static assets
```

Separation of concerns:
- **UI & Routing (`app/`, `components/`, `features/`)** remain decoupled from raw pricing tables and external SDKs.
- **Validation & Contracts (`types/`, `lib/env.ts`)** enforce strict runtime boundaries using Zod schemas before data enters calculation or persistence layers.
- **Deterministic Core (planned under `features/cost-engine/` or `lib/`)** will consist of pure, side-effect-free TypeScript functions verified by Vitest.

## 2. Planned Application Modules

1. **Landing & Marketing (`features/landing/`)**
   - Public overview at `/` introducing TokenWise, explaining the workflow, and directing users to `/workload`.
2. **Workload Intake (`features/workload/`)**
   - Dual-mode intake at `/workload`: structured parameter controls and an optional plain-English prompt parser.
3. **Plain-English Parser (Planned Server Module)**
   - Server-only Gemini adapter converting unstructured text into the `WorkloadInput` Zod schema, keeping extraction strictly separate from pricing math.
4. **Deterministic Cost Engine (Planned Pure Module)**
   - Computes monthly token throughput, baseline model costs, and optimization scenarios (model tiering, prompt caching, token reduction, batching) from versioned pricing metadata.
5. **Results & Visualisation (`features/report/`)**
   - Renders comparative cost breakdowns, optimization cards, and Recharts visualisations on `/report/[id]` (and results preview).
6. **Persistence & Lead Capture (Planned Data Layer)**
   - Supabase repository module saving anonymized or lead-associated workload reports and serving public report lookups by ID.

## 3. Expected Data Flow

1. **Intake:** User enters workload specs manually or describes their AI system in plain English on `/workload`.
2. **Normalization (if plain-English):** A server route calls Gemini with structured output constraints and validates the returned payload against `workloadInputSchema`. Users can review and adjust all fields before running analysis.
3. **Calculation:** Validated `WorkloadInput` passes into the deterministic cost engine, producing a structured `CostReportSummary` with baseline and optimized projections.
4. **Persistence:** The resulting report snapshot (and optional lead submission) is stored in Supabase, returning a unique report ID.
5. **Sharing:** The user is navigated to `/report/[id]`, where Next.js loads the persisted report from Supabase and renders the dashboard and shareable link.

## 4. Planned Integrations

- **Google Gemini API (Server-side only):** Used solely for translating natural-language workload descriptions into structured `WorkloadInput` objects. Never used to hallucinate pricing or perform financial arithmetic.
- **Supabase (Postgres):** Stores workload snapshots, generated cost reports for `/report/[id]`, and lead-capture records.
- **Recharts (Client visualisation):** Powers interactive cost-comparison bar charts and token-driver breakdowns.

## 5. Security Considerations

- **No Client-Exposed Secrets:** `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` must remain strictly server-side environment variables and never be prefixed with `NEXT_PUBLIC_` or committed to Git.
- **Input Validation at Every Boundary:** All user inputs, AI-extracted payloads, and route parameters will be validated with Zod before calculation or database writes.
- **Prompt Injection Mitigation for AI Intake:** Gemini output from plain-English intake is treated as untrusted input—parsed strictly against a typed Zod schema with bounded numeric ranges and never executed as code or SQL.
- **Least-Privilege Database Access:** Public `/report/[id]` reads will expose only non-sensitive report projections via scoped queries or Row Level Security (RLS) policies, keeping lead contact details private.
- **Rate Limiting & Abuse Protection (Planned):** Server endpoints invoking Gemini or creating persisted reports should enforce request validation and rate limiting prior to production deployment.
