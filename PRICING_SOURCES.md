# TokenWise Verified Pricing Sources

All prices below are in **USD per 1,000,000 tokens** unless explicitly noted otherwise, verified directly from **official provider documentation** on **2026-12-17**. Third-party aggregators and blogs are excluded.

Where pricing is unavailable (e.g., retired models or "Contact Sales" enterprise tiers) or a feature (caching or batch discount) is unsupported, [`lib/model-catalog.ts`](file:///c:/Users/IVY%20MAITI/OneDrive/Desktop/TokenWise/lib/model-catalog.ts) records `null` or `supported: false` rather than inventing numbers.

---

## 1. OpenAI

- **Official Source:** `https://platform.openai.com/docs/pricing` (and model context specs from `https://platform.openai.com/docs/models`)
- **Last Verified:** `2026-12-17`
- **Pricing Notes:**
  - **Context-Length Tiering:** For `gpt-6.3-astra`, `gpt-6.2-sol`, and `gpt-6-luna`, **Short** rates apply up to `272,000` input tokens (including cached input); **Long** rates apply above `272,000` input tokens to all input and output tokens in that request.
  - **Caching:** Explicit/TTL caching on GPT-6 series charges separate `30m` and `12h` write rates in addition to discounted cached read rates. Previous-gen models (`gpt-4.1`, `gpt-4.1-mini`, `gpt-4o`, `gpt-4o-mini`) use implicit prefix caching with no separate write surcharge.
  - **Batch API:** 50% discount off Standard rates (for `gpt-4.1` and `gpt-4o` series, cached input rates are `-` in OpenAI's Batch table).

| Model ID | Tier | Status | Context | Input | Output | Cached Read | Cache Write (Short) | Batch (In / Out) | Long Context (>272K In / Out) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- | :--- | :--- |
| `gpt-6.3-astra` | flagship | available | 1,050,000 | $8.00 | $40.00 | $0.40 | $10.00 (30m) / $20.00 (12h) | $4.00 / $20.00 (50% off) | $16.00 / $60.00 |
| `gpt-6.2-sol` | mid-tier | available | 1,050,000 | $2.00 | $10.00 | $0.10 | $2.50 (30m) / $5.00 (12h) | $1.00 / $5.00 (50% off) | $4.00 / $15.00 |
| `gpt-6-luna` | smallest | available | 1,050,000 | $0.10 | $0.50 | $0.01 | $0.125 (30m) / $0.25 (12h) | $0.05 / $0.25 (50% off) | $0.20 / $0.75 |
| `gpt-4.1` | flagship (prev) | available | 1,047,576 | $2.00 | $8.00 | $0.50 | None (implicit) | $1.00 / $4.00 (50% off) | N/A |
| `gpt-4.1-mini` | mid-tier (prev) | available | 1,047,576 | $0.40 | $1.60 | $0.10 | None (implicit) | $0.20 / $0.80 (50% off) | N/A |
| `gpt-4o` | mid-tier (legacy) | available | 128,000 | $2.50 | $10.00 | $1.25 | None (implicit) | $1.25 / $5.00 (50% off) | N/A |
| `gpt-4o-mini` | smallest (legacy) | available | 128,000 | $0.15 | $0.60 | $0.075 | None (implicit) | $0.075 / $0.30 (50% off) | N/A |

---

## 2. Anthropic

- **Official Sources:**
  - `https://platform.claude.com/docs/en/about-claude/pricing`
  - `https://platform.claude.com/docs/en/models/overview`
  - `https://platform.claude.com/docs/en/about-claude/model-deprecations`
- **Last Verified:** `2026-12-17`
- **Pricing Notes:**
  - **Caching:** Explicit prompt caching charges `1.25x` base input for 5-minute TTL writes and `2.0x` for 1-hour TTL writes. Cache hits are `0.05x` on `claude-opus-5-5` and `claude-sonnet-5-5`, and `0.1x` on `claude-haiku-5-5` and `claude-sonnet-4`.
  - **Haiku 5.5 Tiered Prompt Length:** Prompts `<=100,000` tokens cost `$0.10 / $0.50` (`$0.125` 5m write, `$0.20` 1h write, `$0.01` hit); prompts `>100,000` tokens cost `$0.50 / $2.50` (`$0.625` 5m write, `$1.00` 1h write, `$0.05` hit).
  - **Batch API:** Flat 50% discount on input, output, and cache tokens (stacks with prompt caching).
  - **Tokenizer Notice:** Claude 4.7+ models use a tokenizer producing roughly ~30% more tokens for equivalent text compared to Claude Sonnet 4.6 and earlier.

| Model ID | Tier | Status | Context | Input | Output | Cached Read | Cache Write (5m / 1h) | Batch (In / Out) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- | :--- |
| `claude-opus-5-5` | flagship | available | 1,000,000 | $4.00 | $20.00 | $0.20 | $5.00 / $8.00 | $2.00 / $10.00 (50% off) |
| `claude-sonnet-5-5` | mid-tier | available | 1,000,000 | $2.00 | $10.00 | $0.10 | $2.50 / $4.00 | $1.00 / $5.00 (50% off) |
| `claude-haiku-5-5` | smallest | available | 1,000,000 | $0.10 (<=100K) | $0.50 (<=100K) | $0.01 (<=100K) | $0.125 / $0.20 (<=100K) | $0.05 / $0.25 (50% off) |
| `claude-sonnet-4` | mid-tier | deprecated | 200,000 | $3.00 | $15.00 | $0.30 | $3.75 / $6.00 | $1.50 / $7.50 (50% off) |
| `claude-3-5-haiku` | smallest | retired | 200,000 | `null` | `null` | `null` | `null` | `null` |

> **Flagged Missing Pricing:** `claude-3-5-haiku` (`claude-3-5-haiku-20241022`) was retired on February 19, 2026 and removed from Anthropic's active pricing table; pricing is explicitly `null`. `claude-sonnet-4` is retired on the first-party API (available only via partner cloud endpoints).

---

## 3. Google Gemini

- **Official Sources:**
  - `https://ai.google.dev/gemini-api/docs/pricing`
  - `https://ai.google.dev/gemini-api/docs/models`
- **Last Verified:** `2026-12-17`
- **Pricing Notes:**
  - **Paid Tier Rates:** Paid tier guarantees content is not used to improve Google products and unlocks Batch API and Context Caching.
  - **Thinking Tokens:** Output token prices include internal thinking/reasoning tokens.
  - **Caching Differences:** Gemini 4 models (`gemini-4-carbon`, `gemini-4-hydrogen`) currently use **implicit caching only** (`0.05x` read discount, no storage charge; starting January 12, 2027, Gemini 4 cache writes will cost `1.25x` base input). `gemini-3.8-flash` and `gemini-3.5-flash-lite` use **explicit caching** with an hourly storage fee (`$0.50` or `$1.00` per 1M tokens/hour).
  - **Scheduled Rate Change (`gemini-3.8-flash`):** Introductory rates (`$0.75` in / `$3.75` out) run through December 31, 2026 and transition to `$1.50` in / `$7.50` out on January 1, 2027.
  - **Batch API:** 50% discount on standard Paid Tier rates.

| Model ID | Tier | Status | Context | Input | Output | Cached Read | Cache Write / Storage | Batch (In / Out) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- | :--- |
| `gemini-4-carbon` | flagship | available | 1,000,000 | $4.00 | $20.00 | $0.20 (implicit) | None until Jan 12, 2027 | $2.00 / $10.00 (50% off) |
| `gemini-4-hydrogen` | mid-tier | available | 1,000,000 | $1.50 | $7.50 | $0.075 (implicit) | None until Jan 12, 2027 | $0.75 / $3.75 (50% off) |
| `gemini-3.8-flash` | mid-tier | available | 1,048,576 | $0.75 (thru 2026) | $3.75 (thru 2026) | $0.075 (explicit) | $0.50 / 1M / hr storage | $0.375 / $1.875 (50% off) |
| `gemini-3.5-flash-lite` | smallest | available | 1,048,576 | $0.30 | $2.50 | $0.03 (explicit) | $1.00 / 1M / hr storage | $0.15 / $1.25 (50% off) |
| `gemini-2.5-flash` | mid-tier | deprecated | 1,000,000 | `null` | `null` | `null` | `null` | `null` |

> **Flagged Missing Pricing:** `gemini-2.5-flash` is deprecated and absent from the active Gemini pricing page (`null`), superseded by `gemini-3.5-flash-lite` and `gemini-4-hydrogen`.

---

## 4. Mistral

- **Official Sources:**
  - `https://docs.mistral.ai/inference/pricing`
  - `https://mistral.ai/pricing`
  - `https://docs.mistral.ai/models/mistral-large-4-0`, `https://docs.mistral.ai/models/mistral-small-4-0-26-03`, `https://docs.mistral.ai/models/ministral-3-3b-25-12`
- **Last Verified:** `2026-12-17`
- **Pricing Notes:**
  - **Caching:** Cached input pricing (`$0.07/M`, 90% off) is published for `Mistral Large 4`. On `docs.mistral.ai/inference/pricing`, cached input is marked `-` (unsupported) for `Mistral Small 4` and `Ministral 3 (3B)`.
  - **Batch Processing:** Mistral documents a 50% discount on Batch API requests across supported generalist/edge models.
  - **Regional Inference:** EU/regional endpoints incur a `+10%` premium.

| Model ID | Tier | Status | Context | Input | Output | Cached Read | Cache Write | Batch (In / Out) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- | :--- |
| `mistral-large-latest` (`mistral-large-4-0`) | flagship | available | 1,000,000 | $0.70 | $2.10 | $0.07 | None (implicit) | $0.35 / $1.05 (50% off) |
| `mistral-small-latest` (`mistral-small-4-0-26-03`) | mid-tier | available | 256,000 | $0.15 | $0.60 | Unsupported (`null`) | Unsupported | $0.075 / $0.30 (50% off) |
| `ministral-3b-latest` (`ministral-3-3b-25-12`) | smallest | available | 256,000 | $0.10 | $0.10 | Unsupported (`null`) | Unsupported | $0.05 / $0.05 (50% off) |

---

## 5. DeepSeek

- **Official Source:** `https://api-docs.deepseek.com/quick_start/pricing`
- **Last Verified:** `2026-12-17`
- **Pricing Notes:**
  - **Two-Model Lineup:** DeepSeek officially lists two active API models (`deepseek-v4-pro` and `deepseek-flash`). There is no separate third "smallest" model tier; `deepseek-flash` serves both mid-tier and budget workloads.
  - **Peak vs. Off-Peak Hours:** Peak rates apply `01:00–04:00` and `06:00–10:00 UTC` Monday–Friday (excluding Chinese public holidays). Off-peak hours receive a flat 50% discount across cache hit, cache miss, and output tokens. The catalogue stores standard peak list rates and documents off-peak rates in metadata notes.
  - **Caching & Batch:** Implicit context caching is active with zero write fee; no separate Batch API discount is offered.

| Model ID | Tier | Status | Context | Peak Input (Miss) | Peak Output | Peak Cache Hit | Off-Peak (Miss / Hit / Out) | Batch |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- | :--- |
| `deepseek-v4-pro` | flagship | available | 1,000,000 | $1.32 | $3.96 | $0.044 | $0.66 / $0.022 / $1.98 | Unsupported (`null`) |
| `deepseek-flash` | mid-tier | available | 1,000,000 | $0.30 | $1.20 | $0.006 | $0.15 / $0.003 / $0.60 | Unsupported (`null`) |

---

## 6. Groq (Hosted Open-Weight Provider)

- **Official Sources:**
  - `https://console.groq.com/docs/models`
  - `https://console.groq.com/docs/prompt-caching`
  - `https://console.groq.com/docs/batch`
- **Last Verified:** `2026-12-17`
- **Pricing Notes:**
  - **Self-Serve vs. Enterprise:** On GroqCloud, `openai/gpt-oss-120b` and `openai/gpt-oss-20b` have public production token pricing, and `qwen/qwen3.8-27b` is listed under Preview Models. Legacy Meta Llama models (`llama-3.3-70b-versatile`, `llama-3.1-8b-instant`) are listed as **Enterprise / Contact Sales** without public self-serve prices.
  - **Caching:** Eligible models receive a 50% discount on automatic volatile prefix cache hits with no write charge.
  - **Batch API:** 50% discount on eligible models (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `llama-3.1-8b-instant`, `llama-3.3-70b-versatile`). Batch and prompt caching discounts **do not stack**. `qwen/qwen3.8-27b` is not listed in Groq's Batch API table.

| Model ID | Tier | Status | Context | Input | Output | Cached Read | Batch (In / Out) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| `openai/gpt-oss-120b` | flagship | available | 131,072 | $0.33 | $0.71 | $0.165 (50% off) | $0.165 / $0.355 (50% off) |
| `qwen/qwen3.8-27b` | mid-tier | preview | 131,072 | $0.80 | $4.00 | Unsupported (`null`) | Unsupported (`null`) |
| `openai/gpt-oss-20b` | smallest | available | 131,072 | $0.17 | $0.36 | $0.085 (50% off) | $0.085 / $0.18 (50% off) |
| `llama-3.1-8b-instant` | smallest | enterprise-only | 131,072 | `null` (Contact Sales) | `null` (Contact Sales) | Unsupported (`null`) | 50% off enterprise rate |

---

## 7. Together AI (Hosted Open-Weight Provider)

- **Official Sources:**
  - `https://docs.together.ai/docs/serverless-models`
  - `https://www.together.ai/pricing`
  - `https://docs.together.ai/docs/inference/batch/overview`
- **Last Verified:** `2026-12-17`
- **Pricing Notes:**
  - **Caching:** Cached input rates are published per model on `docs.together.ai/docs/serverless-models`. `Qwen/Qwen3.5-9B` lists `-` (unsupported) for cached input.
  - **Batch API:** Together's Batch Inference documentation states that **50% batch discounts apply only to listed audio models** (`openai/whisper-large-v3`, `nvidia/parakeet-tdt-0.6b-v3`); serverless chat models run in batch jobs at **standard list rates** (`discountPercent: 0`).
  - **US-Only Multiplier:** Dedicated US-only routing (`us-api.together.ai`) adds a 25% premium.

| Model ID | Tier | Status | Context | Input | Output | Cached Read | Batch (In / Out) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| `moonshotai/Kimi-K3.1-Pro` | flagship | available | 1,048,576 | $2.00 | $10.00 | $0.20 | $2.00 / $10.00 (0% discount) |
| `deepseek-ai/DeepSeek-V4.1-Flash` | mid-tier | available | 1,000,000 | $0.30 | $1.20 | $0.006 | $0.30 / $1.20 (0% discount) |
| `zai-org/GLM-5.3-Flash` | smallest | available | 1,048,575 | $0.15 | $0.50 | $0.03 | $0.15 / $0.50 (0% discount) |
| `Qwen/Qwen3.5-9B` | smallest | available | 262,144 | $0.17 | $0.25 | Unsupported (`null`) | $0.17 / $0.25 (0% discount) |

---

## 8. Preserved Legacy Compatibility Identifiers (`pricing: null`)

To avoid breaking existing saved workloads in `localStorage` without silently substituting different models, the catalogue preserves legacy pre-Milestone-1 model IDs with explicit status and `null` pricing where official active pricing is unavailable or retired:

- **OpenAI:** `o3-mini` (`retired` Oct 23, 2026 per `https://platform.openai.com/docs/deprecations`)
- **Anthropic:** `claude-3-7-sonnet` (`retired` Feb 19, 2026 per `https://platform.claude.com/docs/en/about-claude/model-deprecations`)
- **Google Gemini:** `gemini-2.5-pro`, `gemini-2.0-flash` (`deprecated` per `https://ai.google.dev/gemini-api/docs/deprecations`)
- **Mistral:** `mistral-medium-latest` (`deprecated` — unlisted on `https://docs.mistral.ai/inference/pricing`)
- **DeepSeek:** `deepseek-chat`, `deepseek-reasoner` (`deprecated` — superseded by `deepseek-flash` / `deepseek-v4-pro`)
- **Groq:** `llama-3.3-70b-versatile` (`enterprise-only` Contact Sales; 50% batch discount on enterprise rates), `mixtral-8x7b-32768` (`retired`)
- **Together AI:** `meta-llama/Llama-3.3-70B-Instruct-Turbo`, `Qwen/Qwen2.5-72B-Instruct-Turbo`, `deepseek-ai/DeepSeek-V3` (`deprecated` — unlisted on `https://docs.together.ai/docs/serverless-models`)
