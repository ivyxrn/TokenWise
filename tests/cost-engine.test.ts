import { describe, expect, it } from "vitest";
import {
  analyzeWorkloadCosts,
  analyzeWorkloadPortfolio,
} from "@/lib/cost-engine/analyze-workloads";
import { calculateStandardSliceCostUsd } from "@/lib/cost-engine/model-cost";
import { resolveEffectiveModelRates } from "@/lib/cost-engine/pricing-resolver";
import { MODEL_CATALOG, getCatalogModelById } from "@/lib/model-catalog";
import type { WorkloadConfig } from "@/types/workload";

function makeWorkload(
  overrides: Partial<WorkloadConfig> = {}
): WorkloadConfig {
  return {
    id: "w-1",
    name: "Test Workload",
    provider: "openai",
    model: "gpt-4.1",
    requestsPerMonth: 50_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 300,
    taskType: "chat",
    qualityRequirement: "good-enough",
    repeatedPrefixPercentage: 0,
    batchableRequestsPercentage: 0,
    ...overrides,
  };
}

describe("Deterministic Cost Calculation Engine", () => {
  it("calculates exact standard monthly cost for OpenAI GPT-4.1", () => {
    const workload = makeWorkload({
      provider: "openai",
      model: "gpt-4.1",
      requestsPerMonth: 50_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 300,
    });

    const result = analyzeWorkloadCosts(workload);

    // 50,000 * 1,000 = 50M in * $2.00/M = $100.00
    // 50,000 * 300 = 15M out * $8.00/M = $120.00
    expect(result.baselineStatus).toBe("ok");
    expect(result.baselineMonthlyCostUsd).toBeCloseTo(220.0, 6);
  });

  it("calculates implicit cached input savings for DeepSeek V4 Pro", () => {
    const workload = makeWorkload({
      provider: "deepseek",
      model: "deepseek-v4-pro",
      requestsPerMonth: 10_000,
      avgInputTokens: 10_000,
      avgOutputTokens: 1_000,
      repeatedPrefixPercentage: 80,
    });

    const result = analyzeWorkloadCosts(workload);

    // Uncached: 100M * $1.32 + 10M * $3.96 = $132.00 + $39.60 = $171.60
    // Cached (80%): 80M * $0.044 ($3.52) + 20M * $1.32 ($26.40) + $39.60 = $69.52
    expect(result.baselineMonthlyCostUsd).toBeCloseTo(171.6, 6);
    expect(result.standaloneLevers.caching.status).toBe("applied");
    expect(result.standaloneLevers.caching.isGuaranteed).toBe(true);
    expect(result.standaloneLevers.caching.netCachedCostUsd).toBeCloseTo(
      69.52,
      6
    );
    expect(result.standaloneLevers.caching.savingsUsd).toBeCloseTo(102.08, 6);
  });

  it("enforces missing explicit cache assumptions without reporting uncertain savings as guaranteed", () => {
    const explicitWriteWorkload = makeWorkload({
      provider: "openai",
      model: "gpt-6.3-astra",
      requestsPerMonth: 10_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
      qualityRequirement: "must-stay-frontier",
      repeatedPrefixPercentage: 60,
    });

    // Missing cacheWritesPerMonth on explicit-write model
    const incompleteWrite = analyzeWorkloadCosts(explicitWriteWorkload, {
      routing: { enabled: false },
    });
    expect(incompleteWrite.standaloneLevers.caching.status).toBe(
      "incomplete_assumptions"
    );
    expect(incompleteWrite.standaloneLevers.caching.isGuaranteed).toBe(false);
    expect(incompleteWrite.standaloneLevers.caching.savingsUsd).toBe(0);
    expect(
      incompleteWrite.standaloneLevers.caching.missingAssumptions
    ).toContain("cacheWritesPerMonth");

    // Gemini 3.8 Flash charges hourly storage; missing storageHoursPerMonth must fail cleanly
    const geminiStorageWorkload = makeWorkload({
      provider: "google-gemini",
      model: "gemini-3.8-flash",
      requestsPerMonth: 10_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
      repeatedPrefixPercentage: 50,
    });
    const incompleteStorage = analyzeWorkloadCosts(geminiStorageWorkload);
    expect(incompleteStorage.standaloneLevers.caching.status).toBe(
      "incomplete_assumptions"
    );
    expect(incompleteStorage.standaloneLevers.caching.isGuaranteed).toBe(false);
    expect(incompleteStorage.standaloneLevers.caching.savingsUsd).toBe(0);
    expect(
      incompleteStorage.standaloneLevers.caching.missingAssumptions
    ).toContain("storageHoursPerMonth");

    // With explicit assumptions supplied, write/read/storage costs are accurately computed
    const completeExplicitWrite = analyzeWorkloadCosts(
      makeWorkload({
        provider: "anthropic",
        model: "claude-sonnet-5-5",
        requestsPerMonth: 10_000,
        avgInputTokens: 2_000,
        avgOutputTokens: 500,
        repeatedPrefixPercentage: 50, // 1,000 prefix tokens/req = 10M prefix tokens total
      }),
      {
        cacheAssumptions: {
          ttlTier: "short", // 5m write $2.50/M, read $0.10/M
          cacheWritesPerMonth: 100, // 0.1M write tokens, 9.9M read tokens
        },
      }
    );
    // Uncached: 20M * $2 + 5M * $10 = $40 + $50 = $90.00
    // Cached: 10M * $2 ($20) + 0.1M * $2.50 ($0.25) + 9.9M * $0.10 ($0.99) + $50 = $71.24 -> savings $18.76
    expect(completeExplicitWrite.standaloneLevers.caching.status).toBe(
      "applied"
    );
    expect(completeExplicitWrite.standaloneLevers.caching.isGuaranteed).toBe(
      true
    );
    expect(
      completeExplicitWrite.standaloneLevers.caching.netCachedCostUsd
    ).toBeCloseTo(71.24, 6);
    expect(completeExplicitWrite.standaloneLevers.caching.savingsUsd).toBeCloseTo(
      18.76,
      6
    );
  });

  it("applies long-context pricing thresholds cleanly for GPT-6.3 Astra (272K) and Claude Haiku 5.5 (100K)", () => {
    const astra = getCatalogModelById("gpt-6.3-astra")!;
    const atBoundary = resolveEffectiveModelRates(astra, {
      avgInputTokens: 272_000,
      avgOutputTokens: 1_000,
    });
    const overBoundary = resolveEffectiveModelRates(astra, {
      avgInputTokens: 272_001,
      avgOutputTokens: 1_000,
    });

    expect(atBoundary.isLongContextActive).toBe(false);
    expect(overBoundary.isLongContextActive).toBe(true);
    expect(overBoundary.standardInputPerMillion).toBe(16.0);
    expect(overBoundary.standardOutputPerMillion).toBe(60.0);
    expect(overBoundary.cachedInputPerMillion).toBe(0.8);
    expect(overBoundary.batchInputPerMillion).toBe(8.0);

    expect(
      calculateStandardSliceCostUsd(1_000, 272_000, 1_000, atBoundary)
    ).toBeCloseTo(2216.0, 6);
    expect(
      calculateStandardSliceCostUsd(1_000, 272_001, 1_000, overBoundary)
    ).toBeCloseTo(4412.016, 6);

    const haiku = getCatalogModelById("claude-haiku-5-5")!;
    const haikuLong = resolveEffectiveModelRates(haiku, {
      avgInputTokens: 120_000,
      avgOutputTokens: 1_000,
    });
    expect(haikuLong.isLongContextActive).toBe(true);
    expect(haikuLong.standardInputPerMillion).toBe(0.5);
    expect(haikuLong.standardOutputPerMillion).toBe(2.5);
    expect(haikuLong.cachedInputPerMillion).toBe(0.05);
    expect(haikuLong.cacheWritePerMillion).toBe(0.625);
    expect(haikuLong.batchInputPerMillion).toBe(0.25);
    expect(haikuLong.batchOutputPerMillion).toBe(1.25);
  });

  it("handles Batch API discounts, 0% batch endpoints (Together AI), and unsupported Batch (DeepSeek)", () => {
    const gptSolBatch = analyzeWorkloadCosts(
      makeWorkload({
        provider: "openai",
        model: "gpt-6.2-sol",
        requestsPerMonth: 100_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        batchableRequestsPercentage: 40,
      })
    );
    // Baseline: 100M * $2 + 50M * $10 = $700.00. 40% @ 50% off -> $140.00 savings
    expect(gptSolBatch.baselineMonthlyCostUsd).toBeCloseTo(700.0, 6);
    expect(gptSolBatch.standaloneLevers.batch.status).toBe("applied");
    expect(gptSolBatch.standaloneLevers.batch.savingsUsd).toBeCloseTo(140.0, 6);

    // Together AI batch.supported === true, but discountPercent === 0 -> $0 savings
    const togetherBatch = analyzeWorkloadCosts(
      makeWorkload({
        provider: "together-ai",
        model: "moonshotai/Kimi-K3.1-Pro",
        requestsPerMonth: 10_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        batchableRequestsPercentage: 100,
      })
    );
    expect(togetherBatch.standaloneLevers.batch.status).toBe("zero_discount");
    expect(togetherBatch.standaloneLevers.batch.savingsUsd).toBe(0);

    // DeepSeek batch.supported === false -> $0 savings
    const deepSeekBatch = analyzeWorkloadCosts(
      makeWorkload({
        provider: "deepseek",
        model: "deepseek-flash",
        requestsPerMonth: 10_000,
        avgInputTokens: 1_000,
        avgOutputTokens: 500,
        batchableRequestsPercentage: 100,
      })
    );
    expect(deepSeekBatch.standaloneLevers.batch.status).toBe("unsupported");
    expect(deepSeekBatch.standaloneLevers.batch.savingsUsd).toBe(0);
  });

  it("handles missing and enterprise-only pricing without converting missing rates into $0", () => {
    const deprecatedWorkload = makeWorkload({
      provider: "google-gemini",
      model: "gemini-2.5-pro",
      requestsPerMonth: 25_000,
      avgInputTokens: 1_500,
      avgOutputTokens: 400,
    });
    const deprecatedResult = analyzeWorkloadCosts(deprecatedWorkload);
    expect(deprecatedResult.baselineStatus).toBe("pricing_unavailable");
    expect(deprecatedResult.baselineMonthlyCostUsd).toBeNull();
    expect(deprecatedResult.combinedPipeline.downgrade.recommendedModelId).toBeTruthy();
    expect(deprecatedResult.combinedPipeline.totalMonthlySavingsUsd).toBeNull();

    const enterpriseWorkload = makeWorkload({
      provider: "groq",
      model: "llama-3.1-8b-instant",
    });
    const enterpriseResult = analyzeWorkloadCosts(enterpriseWorkload);
    expect(enterpriseResult.baselineStatus).toBe("pricing_unavailable");
    expect(enterpriseResult.baselineMonthlyCostUsd).toBeNull();
    expect(enterpriseResult.warnings.length).toBeGreaterThan(0);
  });

  it("respects provider-specific batch and prompt caching stacking rules", () => {
    // Groq forbids stacking batch + caching: cache 80% reduces cost MORE than 50% batch alone,
    // so batchable slice stays on caching ($0 incremental batch savings) rather than double-discounting.
    const groqWorkload = makeWorkload({
      id: "w-groq",
      provider: "groq",
      model: "openai/gpt-oss-120b",
      requestsPerMonth: 100_000,
      avgInputTokens: 10_000,
      avgOutputTokens: 100,
      qualityRequirement: "cheapest-that-works",
      repeatedPrefixPercentage: 80,
      batchableRequestsPercentage: 50,
    });

    const groqOnlyCatalog = [getCatalogModelById("openai/gpt-oss-120b")!];
    const groqResult = analyzeWorkloadCosts(groqWorkload, {
      catalog: groqOnlyCatalog,
      routing: { enabled: false },
    });

    // Uncached: 1000M * $0.33 ($330) + 10M * $0.71 ($7.10) = $337.10
    // Cached 80%: 800M * $0.165 ($132) + 200M * $0.33 ($66) + $7.10 = $205.10 -> caching saves $132.00
    // Batch uncached on 50% slice: 0.5 * (1000M * $0.165 + 10M * $0.355) = $84.275
    // Cached on 50% slice: 0.5 * $205.10 = $102.55 -> batch is STILL cheaper ($102.55 - $84.275 = $18.275),
    // critically NOT multiplying 50% off on top of $132 cached rate!
    expect(groqResult.combinedPipeline.caching.savingsUsd).toBeCloseTo(132.0, 6);
    expect(groqResult.combinedPipeline.batch.stacksWithCaching).toBe(false);
    expect(groqResult.combinedPipeline.batch.savingsUsd).toBeCloseTo(18.275, 6);
    expect(groqResult.combinedPipeline.optimizedMonthlyCostUsd).toBeCloseTo(
      337.1 - 132.0 - 18.275,
      6
    );

    // Anthropic explicitly stacks 50% batch with explicit prompt caching
    const claudeCatalog = [getCatalogModelById("claude-sonnet-5-5")!];
    const claudeWorkload = makeWorkload({
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      requestsPerMonth: 10_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
      repeatedPrefixPercentage: 50,
      batchableRequestsPercentage: 40,
    });
    const claudeResult = analyzeWorkloadCosts(claudeWorkload, {
      catalog: claudeCatalog,
      routing: { enabled: false },
      cacheAssumptions: { ttlTier: "short", cacheWritesPerMonth: 100 },
    });
    // Baseline: $90.00; Caching saves $18.76 -> post-cache = $71.24
    // Batch 40% stacks 50% off on post-cache: 0.40 * 0.50 * $71.24 = $14.248
    expect(claudeResult.combinedPipeline.batch.stacksWithCaching).toBe(true);
    expect(claudeResult.combinedPipeline.batch.savingsUsd).toBeCloseTo(14.248, 6);
    expect(claudeResult.combinedPipeline.optimizedMonthlyCostUsd).toBeCloseTo(
      71.24 - 14.248,
      6
    );
  });

  it("prevents double-counting across Downgrade -> Routing -> Caching -> Batch -> Committed Capacity", () => {
    const workload = makeWorkload({
      provider: "openai",
      model: "gpt-6.3-astra",
      requestsPerMonth: 50_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
      taskType: "chat",
      qualityRequirement: "good-enough",
      repeatedPrefixPercentage: 50,
      batchableRequestsPercentage: 40,
    });

    const result = analyzeWorkloadCosts(workload, {
      committedCapacity: { enabled: true },
      cacheAssumptions: { ttlTier: "short", cacheWritesPerMonth: 250 },
    });

    const p = result.combinedPipeline;
    expect(p.isAdditive).toBe(true);
    expect(result.standaloneLevers.isAdditive).toBe(false);
    expect(p.downgrade.status).toBe("applied");
    expect(p.downgrade.recommendedModelId).not.toBe("gpt-6.3-astra");
    expect(p.routing.split.simplePercentage).toBe(20);
    expect(p.routing.split.complexPercentage).toBe(80);
    expect(p.routing.split.isDefaultAssumedSplit).toBe(true);
    expect(p.committedCapacity.status).toBe("applied");
    expect(p.committedCapacity.isAssumedDiscount).toBe(true);

    // Core non-double-counting invariant: sum of sequential pipeline levers equals total savings
    const summedLevers =
      p.downgrade.savingsUsd +
      p.routing.savingsUsd +
      p.caching.savingsUsd +
      p.batch.savingsUsd +
      p.committedCapacity.savingsUsd;

    expect(result.baselineMonthlyCostUsd).not.toBeNull();
    expect(p.optimizedMonthlyCostUsd).not.toBeNull();
    expect(p.totalMonthlySavingsUsd).toBeCloseTo(summedLevers, 8);
    expect(
      result.baselineMonthlyCostUsd! - p.optimizedMonthlyCostUsd!
    ).toBeCloseTo(summedLevers, 8);
    // Committed capacity (20%) must be calculated on residual spend, NOT 20% of baseline
    expect(p.committedCapacity.savingsUsd).toBeLessThan(
      result.baselineMonthlyCostUsd! * 0.2
    );

    // Also verify configurable routing split (e.g. 35% simple / 65% complex)
    const customSplit = analyzeWorkloadCosts(workload, {
      routing: { enabled: true, simpleTrafficPercentage: 35 },
    });
    expect(customSplit.combinedPipeline.routing.split.simplePercentage).toBe(35);
    expect(
      customSplit.combinedPipeline.routing.split.isDefaultAssumedSplit
    ).toBe(false);
  });

  it("applies committed capacity (flat 20% assumption) only when enabled and supported", () => {
    const deepSeekWorkload = makeWorkload({
      provider: "deepseek",
      model: "deepseek-v4-pro",
      qualityRequirement: "must-stay-frontier",
    });
    // Default disabled
    const disabled = analyzeWorkloadCosts(
      makeWorkload({ provider: "openai", model: "gpt-4.1" })
    );
    expect(disabled.combinedPipeline.committedCapacity.status).toBe("disabled");
    expect(disabled.combinedPipeline.committedCapacity.savingsUsd).toBe(0);

    // Enabled, but DeepSeek has committedCapacity.supported === false
    const unsupported = analyzeWorkloadCosts(deepSeekWorkload, {
      catalog: [getCatalogModelById("deepseek-v4-pro")!],
      committedCapacity: { enabled: true },
    });
    expect(unsupported.combinedPipeline.committedCapacity.status).toBe(
      "unsupported"
    );
    expect(unsupported.combinedPipeline.committedCapacity.savingsUsd).toBe(0);
  });

  it("enforces model context-window limits and Must stay frontier no-fallback behaviour", () => {
    const largePrompt = makeWorkload({
      provider: "openai",
      model: "gpt-6.3-astra",
      avgInputTokens: 200_000,
      avgOutputTokens: 10_000, // 210K total exceeds 128K/131K models
      qualityRequirement: "cheapest-that-works",
    });

    const result = analyzeWorkloadCosts(largePrompt);
    const candidateIds = result.selectionResult.candidates.map(
      (c) => c.model.id
    );
    expect(candidateIds).not.toContain("gpt-4o");
    expect(candidateIds).not.toContain("gpt-4o-mini");
    expect(candidateIds).not.toContain("openai/gpt-oss-120b");
    expect(candidateIds).not.toContain("openai/gpt-oss-20b");

    // Must stay frontier with only non-frontier models in catalog returns no_eligible_model
    const nonFrontierCatalog = MODEL_CATALOG.filter((m) => !m.frontierEligible);
    const frontierBlocked = analyzeWorkloadCosts(
      makeWorkload({
        provider: "openai",
        model: "gpt-4.1",
        qualityRequirement: "must-stay-frontier",
      }),
      { catalog: nonFrontierCatalog }
    );
    expect(frontierBlocked.selectionResult.status).toBe("no_eligible_model");
    expect(frontierBlocked.combinedPipeline.downgrade.status).toBe(
      "no_eligible_model"
    );
    expect(
      frontierBlocked.combinedPipeline.downgrade.recommendedModelId
    ).toBeNull();
  });

  it("resolves scheduled 2027 price transitions via asOfDate and warns on incomplete future specs", () => {
    const flashWorkload = makeWorkload({
      provider: "google-gemini",
      model: "gemini-3.8-flash",
      requestsPerMonth: 10_000,
      avgInputTokens: 10_000, // 100M in
      avgOutputTokens: 1_000, // 10M out
      repeatedPrefixPercentage: 50,
    });

    // Dec 2026 introductory rates: $0.75/M in + $3.75/M out -> 100 * 0.75 + 10 * 3.75 = $112.50
    const dec2026 = analyzeWorkloadCosts(flashWorkload, {
      asOfDate: "2026-12-17",
    });
    expect(dec2026.baselineMonthlyCostUsd).toBeCloseTo(112.5, 6);

    // Jan 2027 rates: $1.50/M in + $7.50/M out -> 100 * 1.50 + 10 * 7.50 = $225.00
    const jan2027 = analyzeWorkloadCosts(flashWorkload, {
      asOfDate: "2027-01-01",
    });
    expect(jan2027.baselineMonthlyCostUsd).toBeCloseTo(225.0, 6);
    expect(jan2027.baselineRates?.scheduledChangeStatus).toBe("applied");

    // Gemini 4 Carbon after Jan 12, 2027 has incomplete scheduled cache-write specs -> warn, don't guess
    const gemini4Future = analyzeWorkloadCosts(
      makeWorkload({
        provider: "google-gemini",
        model: "gemini-4-carbon",
        repeatedPrefixPercentage: 50,
        qualityRequirement: "must-stay-frontier",
      }),
      {
        asOfDate: "2027-02-01",
        catalog: [getCatalogModelById("gemini-4-carbon")!],
      }
    );
    expect(gemini4Future.baselineRates?.scheduledChangeStatus).toBe(
      "incomplete"
    );
    expect(gemini4Future.standaloneLevers.caching.status).toBe(
      "incomplete_assumptions"
    );
    expect(gemini4Future.standaloneLevers.caching.isGuaranteed).toBe(false);
    expect(gemini4Future.standaloneLevers.caching.savingsUsd).toBe(0);
  });

  it("aggregates multiple workloads into exact portfolio totals without intermediate rounding", () => {
    const w1 = makeWorkload({
      id: "line-1",
      name: "Primary Support",
      provider: "openai",
      model: "gpt-4.1",
      requestsPerMonth: 50_000,
      avgInputTokens: 1_000,
      avgOutputTokens: 300,
    }); // Baseline: $220.00
    const w2 = makeWorkload({
      id: "line-2",
      name: "Micro Classifier",
      provider: "mistral",
      model: "ministral-3b-latest",
      taskType: "classification-extraction",
      requestsPerMonth: 1_234,
      avgInputTokens: 1_000,
      avgOutputTokens: 200,
    }); // Baseline: (1.234 * $0.10) + (0.2468 * $0.10) = $0.14808
    const w3 = makeWorkload({
      id: "line-3",
      name: "Legacy Deprecated",
      provider: "google-gemini",
      model: "gemini-2.5-pro",
    }); // Unpriced baseline

    const portfolio = analyzeWorkloadPortfolio([w1, w2, w3]);

    expect(portfolio.pricedWorkloadCount).toBe(2);
    expect(portfolio.unpricedWorkloadCount).toBe(1);
    expect(portfolio.totalBaselineMonthlyCostUsd).toBeCloseTo(220.14808, 6);
    expect(portfolio.totalOptimizedMonthlyCostUsd).not.toBeNull();
    expect(portfolio.totalMonthlySavingsUsd).toBeCloseTo(
      portfolio.totalBaselineMonthlyCostUsd! -
        portfolio.totalOptimizedMonthlyCostUsd!,
      8
    );

    const leverSum =
      portfolio.pipelineLeverTotalsUsd.downgrade +
      portfolio.pipelineLeverTotalsUsd.routing +
      portfolio.pipelineLeverTotalsUsd.caching +
      portfolio.pipelineLeverTotalsUsd.batch +
      portfolio.pipelineLeverTotalsUsd.committedCapacity;
    expect(portfolio.totalMonthlySavingsUsd).toBeCloseTo(leverSum, 8);
  });

  it("handles baseline context overflow with no eligible replacement without falling back to baseline", () => {
    const gpt4oOnly = [getCatalogModelById("gpt-4o")!];
    const workload = makeWorkload({
      provider: "openai",
      model: "gpt-4o", // 128K context window
      requestsPerMonth: 1_000,
      avgInputTokens: 200_000,
      avgOutputTokens: 10_000, // 210K total exceeds 128K
    });

    const result = analyzeWorkloadCosts(workload, {
      asOfDate: "2026-12-17",
      catalog: gpt4oOnly,
    });

    // Baseline standard cost ($200M * $2.50 + 10M * $10 = $600) is preserved separately
    expect(result.baselineStatus).toBe("ok");
    expect(result.baselineMonthlyCostUsd).toBeCloseTo(600.0, 6);
    // Optimized cost and savings must stay null; never fall back to overflowing baseline
    expect(result.combinedPipeline.status).toBe("no_eligible_model");
    expect(result.combinedPipeline.downgrade.status).toBe("no_eligible_model");
    expect(result.combinedPipeline.optimizedMonthlyCostUsd).toBeNull();
    expect(result.combinedPipeline.totalMonthlySavingsUsd).toBeNull();
    expect(result.combinedPipeline.totalSavingsPercentage).toBeNull();
    expect(result.warnings.some((w) => /context window/i.test(w))).toBe(true);
  });

  it("requires explicit asOfDate in production and warns on non-production fallback when omitted", () => {
    const flash = makeWorkload({
      provider: "google-gemini",
      model: "gemini-3.8-flash",
      requestsPerMonth: 10_000,
      avgInputTokens: 10_000,
      avgOutputTokens: 1_000,
    });

    // Non-production omitted asOfDate falls back with an explicit warning
    const omitted = analyzeWorkloadCosts(flash);
    expect(omitted.asOfDate).toBe("2026-12-17");
    expect(
      omitted.warnings.some((w) => /fallback date 2026-12-17/i.test(w))
    ).toBe(true);

    // Explicit dates before vs on/after Jan 1, 2027 transition cleanly
    const dec31 = analyzeWorkloadCosts(flash, { asOfDate: "2026-12-31" });
    expect(dec31.baselineMonthlyCostUsd).toBeCloseTo(112.5, 6);
    const jan01 = analyzeWorkloadCosts(flash, { asOfDate: "2027-01-01" });
    expect(jan01.baselineMonthlyCostUsd).toBeCloseTo(225.0, 6);

    // Production callers omitting or passing invalid asOfDate must throw
    expect(() =>
      analyzeWorkloadCosts(flash, { nodeEnv: "production" })
    ).toThrow(/asOfDate.*required in production/i);
    expect(() =>
      analyzeWorkloadCosts(flash, {
        nodeEnv: "production",
        asOfDate: "not-a-date",
      })
    ).toThrow(/Invalid effective pricing date/i);
  });

  it("allocates global explicit-cache assumptions proportionally across routed slices without double-charging writes/storage", () => {
    // Baseline flagship (gemini-4-carbon) downgrades to mid-tier gemini-3.8-flash in Step 1,
    // then Step 2 routes 80% gemini-3.8-flash / 20% gemini-3.5-flash-lite (both explicit-storage).
    const threeGeminiCatalog = [
      getCatalogModelById("gemini-4-carbon")!,
      getCatalogModelById("gemini-3.8-flash")!,
      getCatalogModelById("gemini-3.5-flash-lite")!,
    ];
    const workload = makeWorkload({
      provider: "google-gemini",
      model: "gemini-4-carbon",
      requestsPerMonth: 10_000,
      avgInputTokens: 10_000, // 80% prefix = 8,000 tokens/req -> 0.008M prefix/req
      avgOutputTokens: 1_000,
      taskType: "classification-extraction",
      qualityRequirement: "good-enough",
      repeatedPrefixPercentage: 80,
    });

    const routed = analyzeWorkloadCosts(workload, {
      asOfDate: "2026-12-17",
      catalog: threeGeminiCatalog,
      routing: { enabled: true, simpleTrafficPercentage: 20 },
      cacheAssumptions: { storageHoursPerMonth: 100 },
    });

    // Global storageHoursPerMonth=100 allocated 80h to primary (3.8-flash @ $0.50/M/hr) + 20h to simple (3.5-flash-lite @ $1.00/M/hr):
    // Primary (8,000 reqs = 80M in, 8M out):
    //   16M*$0.75 ($12) + 64M*$0.075 ($4.80) + storage (0.008*$0.50*80 = $0.32) + 8M*$3.75 ($30) = $47.12
    //   Primary uncached = 80*0.75 + 8*3.75 = $90 -> saving = $42.88
    // Simple (2,000 reqs = 20M in, 2M out):
    //   4M*$0.30 ($1.20) + 16M*$0.03 ($0.48) + storage (0.008*$1.00*20 = $0.16) + 2M*$2.50 ($5) = $6.84
    //   Simple uncached = 20*0.30 + 2*2.50 = $11 -> saving = $4.16
    // Total caching savings = $42.88 + $4.16 = $47.04 (if full 100h were billed twice, total would be $46.80)
    expect(routed.combinedPipeline.downgrade.recommendedModelId).toBe(
      "gemini-3.8-flash"
    );
    expect(routed.combinedPipeline.routing.status).toBe("applied");
    expect(routed.combinedPipeline.routing.simpleModelId).toBe(
      "gemini-3.5-flash-lite"
    );
    expect(routed.combinedPipeline.caching.status).toBe("applied");
    expect(routed.combinedPipeline.caching.savingsUsd).toBeCloseTo(47.04, 6);
    expect(
      routed.warnings.some((w) => /proportionally by routing share/i.test(w))
    ).toBe(true);

    // Explicit per-model overrides take precedence over proportional allocation
    const perModel = analyzeWorkloadCosts(workload, {
      asOfDate: "2026-12-17",
      catalog: threeGeminiCatalog,
      routing: { enabled: true, simpleTrafficPercentage: 20 },
      cacheAssumptions: {
        byModelId: {
          "gemini-3.8-flash": { storageHoursPerMonth: 100 },
          "gemini-3.5-flash-lite": { storageHoursPerMonth: 50 },
        },
      },
    });
    // Additional 20h on 3.8-flash (+$0.08) and +30h on 3.5-flash-lite (+$0.24) => $0.32 lower savings ($46.72)
    expect(perModel.combinedPipeline.caching.savingsUsd).toBeCloseTo(46.72, 6);
  });

  it("preserves fixed cache storage fees during non-stacking batch evaluation", () => {
    const flashOnly = [getCatalogModelById("gemini-3.8-flash")!];
    const workload = makeWorkload({
      provider: "google-gemini",
      model: "gemini-3.8-flash",
      requestsPerMonth: 10_000,
      avgInputTokens: 10_000, // 80% prefix = 8,000 tokens/req = 0.008M/req
      avgOutputTokens: 1_000,
      repeatedPrefixPercentage: 80,
      batchableRequestsPercentage: 50,
    });

    const result = analyzeWorkloadCosts(workload, {
      asOfDate: "2026-12-17",
      catalog: flashOnly,
      routing: { enabled: false },
      cacheAssumptions: { storageHoursPerMonth: 720 },
    });

    // Baseline: 100M*$0.75 + 10M*$3.75 = $112.50
    // Step 3 caching: 20M*$0.75 ($15) + 80M*$0.075 ($6) + 0.008*$0.50*720 ($2.88 storage) + 10M*$3.75 ($37.50) = $61.38 -> saves $51.12
    // Step 4 50% non-stacking batch:
    //   Remaining 50% real-time cached MUST still pay full $2.88 fixed storage:
    //     10M*$0.75 ($7.50) + 40M*$0.075 ($3.00) + $2.88 + 5M*$3.75 ($18.75) = $32.13
    //   50% batch: 0.50 * (100M*$0.375 + 10M*$1.875) = $28.125
    //   Combined = $32.13 + $28.125 = $60.255 -> incremental batch savings = $61.38 - $60.255 = $1.125
    expect(result.baselineMonthlyCostUsd).toBeCloseTo(112.5, 6);
    expect(result.combinedPipeline.caching.savingsUsd).toBeCloseTo(51.12, 6);
    expect(result.combinedPipeline.batch.savingsUsd).toBeCloseTo(1.125, 6);
    expect(result.combinedPipeline.optimizedMonthlyCostUsd).toBeCloseTo(
      60.255,
      6
    );
  });

  it("preserves null baseline explanation amounts when pricing is unavailable", () => {
    const deprecatedResult = analyzeWorkloadCosts(
      makeWorkload({ provider: "google-gemini", model: "gemini-2.5-pro" }),
      { asOfDate: "2026-12-17" }
    );
    expect(deprecatedResult.baselineMonthlyCostUsd).toBeNull();
    expect(deprecatedResult.explanations[0].label).toMatch(/baseline/i);
    expect(deprecatedResult.explanations[0].amountUsd).toBeNull();

    const emptyCatalogResult = analyzeWorkloadCosts(
      makeWorkload({ provider: "openai", model: "gpt-4.1" }),
      { asOfDate: "2026-12-17", catalog: [] }
    );
    expect(emptyCatalogResult.baselineMonthlyCostUsd).toBeNull();
    expect(emptyCatalogResult.explanations[0].amountUsd).toBeNull();
    expect(emptyCatalogResult.explanations[1].amountUsd).toBeNull();
  });

  it("classifies negative savings under Must stay frontier as a compliance upgrade", () => {
    const frontierCatalog = [
      getCatalogModelById("gpt-6-luna")!, // $0.10/$0.50, non-frontier
      getCatalogModelById("mistral-large-latest")!, // $0.70/$2.10, frontier
    ];
    const workload = makeWorkload({
      provider: "openai",
      model: "gpt-6-luna",
      requestsPerMonth: 10_000,
      avgInputTokens: 1_000, // 10M in
      avgOutputTokens: 1_000, // 10M out
      qualityRequirement: "must-stay-frontier",
    });

    const result = analyzeWorkloadCosts(workload, {
      asOfDate: "2026-12-17",
      catalog: frontierCatalog,
    });

    // Baseline Luna: 10*$0.10 + 10*$0.50 = $6.00
    // Frontier Mistral Large: 10*$0.70 + 10*$2.10 = $28.00 -> compliance upgrade delta -$22.00
    expect(result.combinedPipeline.downgrade.status).toBe(
      "compliance_upgrade"
    );
    expect(result.combinedPipeline.downgrade.recommendedModelId).toBe(
      "mistral-large-latest"
    );
    expect(result.combinedPipeline.downgrade.savingsUsd).toBeCloseTo(-22.0, 6);
    expect(result.combinedPipeline.optimizedMonthlyCostUsd).toBeCloseTo(
      28.0,
      6
    );
  });

  it("calculates stacked batch component-wise for asymmetric rates without discounting storage", () => {
    const base = getCatalogModelById("gemini-3.8-flash")!;
    const asymmetricStackedModel = {
      ...base,
      id: "synthetic-stacked-storage",
      displayName: "Synthetic Stacked Storage",
      pricing: {
        ...base.pricing,
        inputPerMillion: 2.0,
        outputPerMillion: 10.0,
        caching: {
          ...base.pricing.caching,
          supported: true,
          mode: "explicit" as const,
          cachedInputPerMillion: 0.2,
          cacheStoragePerMillionPerHour: 1.0,
        },
        batch: {
          ...base.pricing.batch,
          supported: true,
          discountPercent: 50,
          batchInputPerMillion: 1.0, // 50% off input
          batchOutputPerMillion: 8.0, // 20% off output (asymmetric)
          stacksWithCaching: true,
        },
      },
    };

    const result = analyzeWorkloadCosts(
      makeWorkload({
        provider: "google-gemini",
        model: "synthetic-stacked-storage",
        requestsPerMonth: 10_000,
        avgInputTokens: 10_000, // 100M in; 50% prefix = 5,000 tokens/req (0.005M)
        avgOutputTokens: 1_000, // 10M out
        repeatedPrefixPercentage: 50,
        batchableRequestsPercentage: 50,
      }),
      {
        asOfDate: "2026-12-17",
        catalog: [asymmetricStackedModel],
        routing: { enabled: false },
        cacheAssumptions: { storageHoursPerMonth: 100 },
      }
    );

    // Baseline: 100*$2 + 10*$10 = $300.00
    // Step 3 caching:
    //   uncached in = 50M * $2 = $100
    //   cached read = 50M * $0.20 = $10
    //   storage = 0.005M * $1.00 * 100h = $0.50
    //   output = 10M * $10 = $100
    //   total = $210.50 -> caching savings = $89.50
    // Step 4 stacked batch (component-wise; storage $0.50 is NOT discounted):
    //   input+cache variable saved = 0.50 * ($100 + $10) * (1 - 1/2) = $27.50
    //   output saved = 0.50 * $100 * (1 - 8/10) = $10.00
    //   total batch savings = $37.50 -> optimized = $210.50 - $37.50 = $173.00
    expect(result.combinedPipeline.caching.savingsUsd).toBeCloseTo(89.5, 6);
    expect(result.combinedPipeline.batch.savingsUsd).toBeCloseTo(37.5, 6);
    expect(result.combinedPipeline.optimizedMonthlyCostUsd).toBeCloseTo(
      173.0,
      6
    );
  });

  it("prevents long-context overrides from masking incomplete scheduled pricing changes", () => {
    const base = getCatalogModelById("claude-haiku-5-5")!;
    const scheduledLongContextModel = {
      ...base,
      id: "synthetic-long-scheduled",
      pricing: {
        ...base.pricing,
        scheduledChanges: [
          {
            effectiveDate: "2027-02-01",
            description: "Unverified 2027 standard and long-context revision.",
            isComplete: false,
            affectedScopes: ["standard", "caching", "batch"] as const,
          },
        ],
      },
    };

    const resolved = resolveEffectiveModelRates(scheduledLongContextModel, {
      avgInputTokens: 150_000, // Triggers >100K long context
      avgOutputTokens: 1_000,
      asOfDate: "2027-03-01",
    });

    expect(resolved.isLongContextActive).toBe(true);
    expect(resolved.scheduledChangeStatus).toBe("incomplete");
    expect(resolved.isPricingAvailable).toBe(false);
    expect(resolved.standardInputPerMillion).toBeNull();
    expect(resolved.standardOutputPerMillion).toBeNull();
    expect(resolved.batchSupported).toBe(false);
  });

  it("matches independent hand-calculated dollar figures across a complete five-lever pipeline", () => {
    const pipelineCatalog = [
      getCatalogModelById("gpt-6.3-astra")!, // Baseline ($8/$40)
      getCatalogModelById("claude-sonnet-5-5")!, // Primary good-enough ($2/$10, stacked 50% batch)
      getCatalogModelById("gpt-6-luna")!, // Secondary routed ($0.10/$0.50, non-stacking 50% batch)
    ];

    const workload = makeWorkload({
      provider: "openai",
      model: "gpt-6.3-astra",
      requestsPerMonth: 100_000,
      avgInputTokens: 4_000, // 400M in; 50% prefix = 2,000 tokens/req
      avgOutputTokens: 1_000, // 100M out
      taskType: "chat",
      qualityRequirement: "good-enough",
      repeatedPrefixPercentage: 50,
      batchableRequestsPercentage: 40,
    });

    const result = analyzeWorkloadCosts(workload, {
      asOfDate: "2026-12-17",
      catalog: pipelineCatalog,
      routing: { enabled: true, simpleTrafficPercentage: 20 },
      cacheAssumptions: { ttlTier: "short", cacheWritesPerMonth: 100 },
      committedCapacity: { enabled: true, discountRate: 0.2 },
    });

    const p = result.combinedPipeline;
    // Step 0 Baseline (Astra): 400*$8 + 100*$40 = $7,200.00
    expect(result.baselineMonthlyCostUsd).toBeCloseTo(7200.0, 6);
    // Step 1 Downgrade (Astra -> Sonnet 5.5): $7,200 - (400*$2 + 100*$10) = $5,400.00
    expect(p.downgrade.savingsUsd).toBeCloseTo(5400.0, 6);
    // Step 2 Routing (20% Sonnet -> Luna): 0.20 * ($1,800 - $90) = $342.00
    expect(p.routing.savingsUsd).toBeCloseTo(342.0, 6);
    // Step 3 Caching (80 writes on Sonnet saves $303.616; 20 writes on Luna saves $3.5954): $307.2114
    expect(p.caching.savingsUsd).toBeCloseTo(307.2114, 6);
    // Step 4 Batch 40% (Sonnet stacked saves $227.2768; Luna non-stacking saves $2.16): $229.4368
    expect(p.batch.savingsUsd).toBeCloseTo(229.4368, 6);
    // Step 5 Committed Capacity (20% of $921.3518 residual): $184.27036
    expect(p.committedCapacity.savingsUsd).toBeCloseTo(184.27036, 6);
    // Final spend & total savings:
    expect(p.optimizedMonthlyCostUsd).toBeCloseTo(737.08144, 6);
    expect(p.totalMonthlySavingsUsd).toBeCloseTo(6462.91856, 6);
  });
});
