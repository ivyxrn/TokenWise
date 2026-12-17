# TokenWise Model Quality & Task Tiers

This document classifies models in [`lib/model-catalog.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/model-catalog.ts) across TokenWise's six supported workload task types (`Chat`, `Classification / Extraction`, `Summarisation`, `Code Generation`, `RAG / Q&A`, and `Agentic / Multi-step`), and defines the deterministic availability and quality-setting selection rules implemented in [`lib/model-selection.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/model-selection.ts).

---

## 1. Classification Methodology & Evidence Basis

To avoid arbitrary claims or assuming the cheapest model fits every task, suitability ratings (`optimal`, `capable`, `limited`) are grounded in **official provider model documentation** verified on **2026-12-17**:

- **OpenAI (`platform.openai.com/docs/models`):** Distinguishes `gpt-6.3-astra` ("flagship model for your hardest projects" — complex reasoning and coding), `gpt-6.2-sol` ("go-to model for everyday work, from coding to powering agents at scale"), and `gpt-6-luna` ("most efficient model for focused, high-volume tasks"), alongside `gpt-4.1` (1M context general coding/RAG).
- **Anthropic (`platform.claude.com/docs/en/models/overview`):** Distinguishes `claude-opus-5-5` ("long-running agentic coding and knowledge work", adaptive thinking always on), `claude-sonnet-5-5` ("best combination of speed and intelligence", adaptive thinking), and `claude-haiku-5-5` ("high-volume, latency-sensitive tasks such as classification, extraction, and routing").
- **Google Gemini (`ai.google.dev/gemini-api/docs/models` & `pricing`):** Distinguishes `gemini-4-carbon` ("most capable reasoning model, built for complex software engineering... autonomous multi-step agents, and long-decode generation up to 1M tokens"), `gemini-4-hydrogen` ("speed and efficiency for everyday coding and agentic workflows"), `gemini-3.8-flash` ("engineering, autonomous agents, and complex enterprise workflows"), and `gemini-3.5-flash-lite` ("high-throughput, low-cost execution for subagent tasks and document parsing... simple data extraction").
- **Mistral (`docs.mistral.ai/models/*`):** Distinguishes `mistral-large-latest` (`Mistral Large 4` — hybrid instruct-and-reasoning MoE for agentic workflows and coding, 1M context), `mistral-small-latest` (`Mistral Small 4` — hybrid instruct/reasoning/coding, 256K context), and `ministral-3b-latest` (`Ministral 3 (3B)` — tiny edge model, 256K context).
- **DeepSeek (`api-docs.deepseek.com/quick_start/pricing`):** Distinguishes `deepseek-v4-pro` (Pro reasoning tier, 1M context) and `deepseek-flash` (`DeepSeek-V4.1-Flash-1214`, agent/long-horizon capable flash tier, 1M context).
- **Groq (`console.groq.com/docs/models`):** Lists `openai/gpt-oss-120b` (120B flagship open-weight reasoning model with built-in code/search tools, ~500 tps), `qwen/qwen3.8-27b` (preview 27B model), and `openai/gpt-oss-20b` (20B ultra-fast ~1000 tps open-weight model).
- **Together AI (`docs.together.ai/docs/serverless-models`):** Hosts `moonshotai/Kimi-K3.1-Pro` (1M context flagship open-weight), `deepseek-ai/DeepSeek-V4.1-Flash` (1M context open-weight flash), `zai-org/GLM-5.3-Flash` (1M context fast open-weight), and `Qwen/Qwen3.5-9B` (compact 9B vision/text model).

### Subjective Placement Notes

- Where public third-party leaderboard percentages are not directly comparable across newly released 2026 model lines (e.g., GPT-6 vs. Claude 5.5 vs. Gemini 4 vs. Kimi K3.1), TokenWise uses **conservative task-tier guardrails**:
  - Smallest-tier models (`gpt-6-luna`, `claude-haiku-5-5`, `gemini-3.5-flash-lite`, `ministral-3b-latest`, `openai/gpt-oss-20b`, `zai-org/GLM-5.3-Flash`, `Qwen/Qwen3.5-9B`) are marked **`limited`** for **Agentic / Multi-step** and **`limited` or `capable`** for **Code Generation**, preventing future downgrade logic from silently routing complex multi-step tool loops onto compact fast-tier models when `Must stay frontier` or high reliability is required. Specifically, `zai-org/GLM-5.3-Flash` is classified as `smallest` with `capable` code-generation suitability (alongside `gpt-6-luna` and `claude-haiku-5-5`), whereas smaller or edge-focused models such as `gemini-3.5-flash-lite`, `ministral-3b-latest`, `openai/gpt-oss-20b`, and `Qwen/Qwen3.5-9B` are rated `limited` for code generation.
  - Conversely, for **Classification / Extraction** and **Summarisation**, structured small/mid-tier models are rated **`optimal`** because provider documentation explicitly targets those workloads for fast tiers and the quality ceiling is constrained by schema adherence rather than open-ended synthesis.

---

## 2. Task-by-Task Suitability Matrix

Ratings: **`optimal`** (recommended first-line fit) · **`capable`** (viable cost-saving or fallback option) · **`limited`** (use only when explicitly permitted; excluded by default).

> Note: Legacy `deprecated`, `retired`, and `enterprise-only` compatibility entries in `lib/model-catalog.ts` (such as `o3-mini`, `claude-sonnet-4`, `claude-3-5-haiku`, `claude-3-7-sonnet`, `gemini-2.5-pro`, `gemini-2.5-flash`, `gemini-2.0-flash`, `llama-3.1-8b-instant`, `llama-3.3-70b-versatile`) are excluded by default under availability filtering below.

| Model | Provider | Tier | Frontier Eligible | Chat | Classification / Extraction | Summarisation | Code Generation | RAG / Q&A | Agentic / Multi-step |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| `gpt-6.3-astra` | OpenAI | flagship | `true` | optimal | optimal | optimal | optimal | optimal | optimal |
| `gpt-6.2-sol` | OpenAI | mid-tier | `false` | optimal | optimal | optimal | optimal | optimal | capable |
| `gpt-6-luna` | OpenAI | smallest | `false` | optimal | optimal | optimal | capable | capable | limited |
| `gpt-4.1` | OpenAI | flagship (prev) | `false` | optimal | optimal | optimal | capable | optimal | capable |
| `gpt-4.1-mini` | OpenAI | mid-tier (prev) | `false` | optimal | optimal | optimal | capable | capable | limited |
| `gpt-4o` | OpenAI | mid-tier (legacy) | `false` | capable | capable | capable | capable | capable | limited |
| `gpt-4o-mini` | OpenAI | smallest (legacy) | `false` | capable | optimal | capable | limited | capable | limited |
| `claude-opus-5-5` | Anthropic | flagship | `true` | optimal | optimal | optimal | optimal | optimal | optimal |
| `claude-sonnet-5-5` | Anthropic | mid-tier | `false` | optimal | optimal | optimal | optimal | optimal | capable |
| `claude-haiku-5-5` | Anthropic | smallest | `false` | optimal | optimal | optimal | capable | capable | limited |
| `gemini-4-carbon` | Google Gemini | flagship | `true` | optimal | optimal | optimal | optimal | optimal | optimal |
| `gemini-4-hydrogen` | Google Gemini | mid-tier | `false` | optimal | optimal | optimal | optimal | optimal | capable |
| `gemini-3.8-flash` | Google Gemini | mid-tier | `false` | optimal | optimal | optimal | capable | optimal | capable |
| `gemini-3.5-flash-lite` | Google Gemini | smallest | `false` | capable | optimal | optimal | limited | capable | limited |
| `mistral-large-latest` | Mistral | flagship | `true` | optimal | optimal | optimal | optimal | optimal | optimal |
| `mistral-small-latest` | Mistral | mid-tier | `false` | optimal | optimal | optimal | capable | capable | capable |
| `ministral-3b-latest` | Mistral | smallest | `false` | capable | optimal | capable | limited | capable | limited |
| `deepseek-v4-pro` | DeepSeek | flagship | `true` | optimal | optimal | optimal | optimal | optimal | optimal |
| `deepseek-flash` | DeepSeek | mid-tier | `false` | optimal | optimal | optimal | optimal | optimal | capable |
| `openai/gpt-oss-120b` | Groq | flagship | `false` | optimal | optimal | optimal | capable | optimal | capable |
| `qwen/qwen3.8-27b` | Groq | mid-tier (preview) | `false` | capable | optimal | capable | capable | capable | limited |
| `openai/gpt-oss-20b` | Groq | smallest | `false` | capable | optimal | capable | limited | capable | limited |
| `moonshotai/Kimi-K3.1-Pro` | Together AI | flagship | `true` | optimal | optimal | optimal | optimal | optimal | optimal |
| `deepseek-ai/DeepSeek-V4.1-Flash` | Together AI | mid-tier | `false` | optimal | optimal | optimal | optimal | optimal | capable |
| `zai-org/GLM-5.3-Flash` | Together AI | smallest | `false` | optimal | optimal | optimal | capable | capable | limited |
| `Qwen/Qwen3.5-9B` | Together AI | smallest | `false` | capable | optimal | capable | limited | capable | limited |

---

## 3. Explicit Frontier Eligibility & Availability Filtering

### Frontier Eligibility (`frontierEligible`)

Frontier eligibility is never inferred from a model's `tier`, `name`, or `family`. Every `CatalogModel` specifies `frontierEligible: boolean`:

- **Eligible (`true`):** Current-generation frontier flagship models: `gpt-6.3-astra`, `claude-opus-5-5`, `gemini-4-carbon`, `mistral-large-latest`, `deepseek-v4-pro`, and `moonshotai/Kimi-K3.1-Pro`.
- **Not Eligible (`false`):**
  - Previous-generation flagships such as `gpt-4.1` and `gemini-2.5-pro` (even though their `tier` is `"flagship"`).
  - High-speed open-weight flagships not positioned as frontier reasoning models (`openai/gpt-oss-120b`).
  - All `mid-tier` and `smallest` models, as well as all `deprecated`, `retired`, `preview`, and `enterprise-only` entries.

### Availability Filtering Policy

All quality settings apply availability filtering before ranking candidates:

- `available`: **Eligible.**
- `preview`: **Excluded by default**; eligible only when preview models are explicitly allowed (surfaced with a clear preview warning).
- `deprecated`: **Always excluded.**
- `retired`: **Always excluded.**
- `enterprise-only`: **Excluded by default**; eligible only when the user explicitly enables enterprise-only models **and** a trusted server-side entitlement resolver verifies access (`verificationSource: "server_verified"`). Caller-supplied booleans such as `hasAccess: true` are ignored and fail closed until backend authentication/entitlements are implemented.

A model never qualifies solely because its `taskSuitability` rating is `optimal` or `capable`.

---

## 4. Quality-Setting Selection Priorities

All three strategies apply a deterministic final tie-breaker — `model.id.localeCompare(..., "en")` — whenever priority rank, cost, and catalog pricing completeness are tied, so selection order never depends on catalog insertion order.

When `estimatedCostsByModelId` is supplied, missing, `null`, `NaN`, infinite, or negative cost entries are never coerced to `$0`. Baseline workload models (`baselineModelId`) remain strictly separate from recommendation candidates and never trigger fallback under `Must stay frontier`.

### Must stay frontier

1. Only consider models with `frontierEligible === true`.
2. Require suitable task ratings (`optimal` or `capable`, excluding `limited`).
3. Apply availability filtering.
4. Rank `optimal` ahead of `capable`, then lower known estimated cost (with unknown/incomplete pricing sorted after priced candidates), then `model.id.localeCompare(..., "en")`.
5. Never silently fall back to a non-frontier model (including a non-frontier baseline workload model).
6. If no eligible model exists, return `status: "no_eligible_model"` and clearly report that no qualifying frontier model is available.

### Good enough is fine

Use this exact preference order (excluding `limited` models by default):

1. Available `mid-tier` models rated `optimal`.
2. Available `mid-tier` models rated `capable`.
3. Available `smallest`-tier models rated `optimal`.
4. Available `smallest`-tier models rated `capable`.

Within each tier/suitability bucket, rank known estimated costs ahead of unknown/incomplete pricing, then tie-break with `model.id.localeCompare(..., "en")`. Suitable models with unknown pricing remain identifiable here because tier and suitability take precedence over unit price.

### Cheapest that works

1. Consider available models rated `optimal` or `capable`.
2. Exclude `limited` models by default.
3. Require verifiable pricing before presenting any model as the cheapest eligible option:
   - Models with incomplete standard catalog pricing (`inputPerMillion === null` or `outputPerMillion === null`) are excluded from primary `candidates` and preserved in `unpricedSuitableCandidates`.
   - When `estimatedCostsByModelId` is non-empty, only candidates with a valid finite non-negative cost estimate are ranked in `candidates`; missing/`null` entries stay in `unpricedSuitableCandidates`.
   - When `estimatedCostsByModelId` is absent or empty (`undefined` or `{}`), `costOrderingApplied` is `false` and complete-pricing suitable models are ordered by suitability (`optimal` before `capable`) then `model.id.localeCompare(..., "en")`.
4. Rank eligible priced candidates by estimated cost ascending, then suitability (`optimal` before `capable`), then `model.id.localeCompare(..., "en")`.
5. If the user explicitly allows `preview` models, they retain `isPreview: true`, `warningCode: "preview_model"`, `warning`, and `availabilityNote` so future recommendation cards and `/report/[id]` views can surface a clear preview warning.
6. Never let a model's `tier` override its `taskSuitability`.
