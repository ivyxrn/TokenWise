# TokenWise — LLM Cost Optimizer

> Initial project architecture draft. Features and pricing integrations will be implemented in subsequent milestones.

## Project Description

**TokenWise** is a developer-focused SaaS web application designed to help engineering and product teams model, understand, and optimize the unit economics of Large Language Model (LLM) workloads. Teams can describe an AI workload in structured fields or plain English, run deterministic cost calculations across models and optimization strategies, and generate shareable optimization reports.

## Intended Users

- **Software & AI Engineers** scoping LLM architectures, prompt lengths, and model-routing strategies before or during production rollout.
- **Technical Founders & Product Managers** forecasting monthly inference spend as user traffic scales.
- **Engineering Leads & FinOps Stakeholders** reviewing shareable cost breakdowns and optimization recommendations.

## Technology Stack

- **Framework:** Next.js (App Router)
- **Language:** TypeScript (strict mode)
- **Styling:** Tailwind CSS v4 + `shadcn/ui` (`@base-ui/react`)
- **Icons:** Lucide React
- **Validation:** Zod
- **Database (Planned):** Supabase
- **Visualisation (Planned):** Recharts
- **Testing:** Vitest

## Installation Instructions

1. Clone the repository and navigate into the project directory:

   ```bash
   git clone <repository-url>
   cd TokenWise
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. (Optional for future milestones) Copy `.env.example` to `.env.local` once Supabase and Gemini credentials are ready:

   ```bash
   cp .env.example .env.local
   ```

## Running the Development Server

Start the local Next.js development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

Useful verification scripts:

```bash
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint check
npm run test        # Run Vitest unit tests
npm run build       # Production build
```

## Planned MVP Features

1. **Workload Input** — Structured intake form for request volume, token sizes, task type, and caching assumptions.
2. **Plain-English AI Workload Intake** — Gemini-powered extraction converting natural-language workload descriptions into validated Zod schemas.
3. **Deterministic LLM Cost Calculation Engine** — Pure, unit-tested TypeScript functions calculating baseline and optimized spend without opaque estimates.
4. **Cost Optimisation Results Dashboard** — Interactive breakdown and Recharts visualisations highlighting savings levers (model routing, prompt caching, batching).
5. **Lead Capture & Supabase Storage** — Persisted workload snapshots, generated reports, and optional contact/lead capture in Supabase.
6. **Shareable Public Reports** — Public read-only report views at `/report/[id]` backed by stored report records.
