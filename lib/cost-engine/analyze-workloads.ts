import { getCatalogModelById } from "@/lib/model-catalog";
import {
  evaluateCommittedCapacityOnSpend,
  evaluateDowngradeLever,
  evaluateSlicePipeline,
  resolveRoutingSplitDisclosure,
  selectRoutingSecondaryModel,
  type EvaluatedSliceState,
} from "@/lib/cost-engine/levers";
import {
  calculateBatchSliceCostUsd,
  calculateStandardSliceCostUsd,
  evaluateCachingOnSlice,
  selectCandidatesWithEstimatedCosts,
} from "@/lib/cost-engine/model-cost";
import {
  resolveAsOfDate,
  resolveEffectiveModelRates,
} from "@/lib/cost-engine/pricing-resolver";
import type {
  BatchCostResult,
  CachingCostResult,
  CalculationLineItem,
  CostCalculationOptions,
  ModelRoutingResult,
  PortfolioCostSummary,
  WorkloadCostAnalysis,
} from "@/types/cost-engine";
import type { WorkloadConfig } from "@/types/workload";

function combineSliceCachingResults(
  slices: readonly EvaluatedSliceState[],
  totalRequests: number
): CachingCostResult {
  if (slices.length === 1) {
    return slices[0].cachingResult;
  }

  const uncachedCostUsd = slices.reduce(
    (sum, s) => sum + (s.cachingResult.uncachedCostUsd ?? 0),
    0
  );
  const netCachedCostUsd = slices.reduce(
    (sum, s) =>
      sum +
      (s.cachingResult.status === "applied" &&
      s.cachingResult.netCachedCostUsd !== null
        ? s.cachingResult.netCachedCostUsd
        : s.standardCostUsd),
    0
  );
  const savingsUsd = slices.reduce(
    (sum, s) => sum + s.cachingResult.savingsUsd,
    0
  );
  const missingAssumptions = Array.from(
    new Set(slices.flatMap((s) => s.cachingResult.missingAssumptions))
  );
  const warnings = Array.from(
    new Set(slices.flatMap((s) => s.cachingResult.warnings))
  );

  const anyApplied = slices.some((s) => s.cachingResult.status === "applied");
  const anyIncomplete = slices.some(
    (s) => s.cachingResult.status === "incomplete_assumptions"
  );
  const allGuaranteed = slices.every((s) => s.cachingResult.isGuaranteed);

  const status = anyApplied
    ? "applied"
    : anyIncomplete
      ? "incomplete_assumptions"
      : slices[0].cachingResult.status;

  return {
    status,
    isGuaranteed: allGuaranteed,
    ttlTierUsed:
      slices.find((s) => s.cachingResult.ttlTierUsed !== null)?.cachingResult
        .ttlTierUsed ?? null,
    uncachedCostUsd,
    netCachedCostUsd,
    savingsUsd,
    missingAssumptions,
    breakdown: null,
    explanation: `Evaluated prompt caching across ${slices.length} routed traffic slices (${totalRequests.toLocaleString()} total requests/mo).`,
    warnings,
  };
}

function combineSliceBatchResults(
  slices: readonly EvaluatedSliceState[]
): BatchCostResult {
  if (slices.length === 1) {
    return slices[0].batchResult;
  }

  const savingsUsd = slices.reduce((sum, s) => sum + s.batchResult.savingsUsd, 0);
  const realTimeRequests = slices.reduce(
    (sum, s) => sum + s.batchResult.realTimeRequests,
    0
  );
  const batchRequests = slices.reduce(
    (sum, s) => sum + s.batchResult.batchRequests,
    0
  );
  const warnings = Array.from(
    new Set(slices.flatMap((s) => s.batchResult.warnings))
  );

  const anyApplied = slices.some((s) => s.batchResult.status === "applied");
  const status = anyApplied ? "applied" : slices[0].batchResult.status;

  return {
    status,
    discountPercent:
      slices.find((s) => s.batchResult.discountPercent !== null)?.batchResult
        .discountPercent ?? null,
    stacksWithCaching: slices.every((s) => s.batchResult.stacksWithCaching),
    savingsUsd,
    realTimeRequests,
    batchRequests,
    explanation: `Evaluated batch processing across ${slices.length} routed traffic slices without double-counting.`,
    warnings,
  };
}

function dedupeStrings(items: readonly string[]): string[] {
  return Array.from(new Set(items.filter((item) => item.trim().length > 0)));
}

/**
 * Analyzes a single workload deterministically:
 * - Baseline monthly cost
 * - Standalone non-additive single-lever scenarios
 * - Sequential combined optimization pipeline (zero double-counting)
 * - Auditable calculation formulas and assumption warnings
 */
export function analyzeWorkloadCosts(
  workload: WorkloadConfig,
  options: CostCalculationOptions = {}
): WorkloadCostAnalysis {
  const { asOfDate, warning: dateWarning } = resolveAsOfDate({
    asOfDate: options.asOfDate,
    nodeEnv: options.nodeEnv,
  });
  const catalog = options.catalog;
  const baselineModel = catalog
    ? catalog.find((m) => m.id === workload.model)
    : getCatalogModelById(workload.model);

  const selection = selectCandidatesWithEstimatedCosts(workload, options);
  const baselineRates = baselineModel
    ? (selection.ratesByModelId.get(baselineModel.id) ??
      resolveEffectiveModelRates(baselineModel, {
        avgInputTokens: workload.avgInputTokens,
        avgOutputTokens: workload.avgOutputTokens,
        asOfDate,
        nodeEnv: options.nodeEnv,
      }))
    : null;

  const baselineMonthlyCostUsd =
    baselineRates !== null
      ? calculateStandardSliceCostUsd(
          workload.requestsPerMonth,
          workload.avgInputTokens,
          workload.avgOutputTokens,
          baselineRates
        )
      : null;

  const baselineStatus =
    baselineMonthlyCostUsd !== null ? "ok" : "pricing_unavailable";

  const warnings: string[] = [];
  if (dateWarning) {
    warnings.push(dateWarning);
  }
  if (baselineRates) {
    warnings.push(...baselineRates.warnings);
  } else {
    warnings.push(
      `Model "${workload.model}" was not found in the verified catalog; baseline pricing is unavailable.`
    );
  }
  if (
    baselineMonthlyCostUsd === null &&
    baselineModel &&
    !baselineRates?.exceedsContextWindow
  ) {
    warnings.push(
      `Baseline pricing is unavailable for ${baselineModel.displayName} (${baselineModel.availability}); missing pricing is never treated as $0.`
    );
  }
  if (selection.contextExcludedModelIds.length > 0) {
    warnings.push(
      `Excluded ${selection.contextExcludedModelIds.length} catalog model(s) whose context window is smaller than ${(workload.avgInputTokens + workload.avgOutputTokens).toLocaleString()} total tokens/request.`
    );
  }

  // Evaluate standalone single levers (measured independently against baseline)
  const downgradeEval = evaluateDowngradeLever({
    workload,
    baselineModel,
    baselineCostUsd: baselineMonthlyCostUsd,
    selection,
  });
  warnings.push(...downgradeEval.warnings);

  const standaloneCaching: CachingCostResult = baselineRates
    ? evaluateCachingOnSlice({
        requestsPerMonth: workload.requestsPerMonth,
        avgInputTokens: workload.avgInputTokens,
        avgOutputTokens: workload.avgOutputTokens,
        repeatedPrefixPercentage: workload.repeatedPrefixPercentage,
        rates: baselineRates,
        cacheAssumptions: options.cacheAssumptions,
      })
    : {
        status: "pricing_unavailable",
        isGuaranteed: false,
        ttlTierUsed: null,
        uncachedCostUsd: null,
        netCachedCostUsd: null,
        savingsUsd: 0,
        missingAssumptions: [],
        breakdown: null,
        explanation: `Baseline pricing unavailable for ${workload.model}.`,
        warnings: [],
      };

  const standaloneBatch: BatchCostResult = (() => {
    const batchFraction = workload.batchableRequestsPercentage / 100;
    const batchRequests = workload.requestsPerMonth * batchFraction;
    const realTimeRequests = workload.requestsPerMonth - batchRequests;

    if (!baselineRates || baselineMonthlyCostUsd === null) {
      return {
        status: "pricing_unavailable",
        discountPercent: null,
        stacksWithCaching: false,
        savingsUsd: 0,
        realTimeRequests,
        batchRequests,
        explanation: `Baseline pricing unavailable for ${workload.model}.`,
        warnings: [],
      };
    }
    if (batchFraction <= 0) {
      return {
        status: "not_applicable",
        discountPercent: baselineRates.batchDiscountPercent,
        stacksWithCaching: baselineRates.batchStacksWithCaching,
        savingsUsd: 0,
        realTimeRequests,
        batchRequests,
        explanation: "No requests marked batchable (0%).",
        warnings: [],
      };
    }
    if (!baselineRates.batchSupported) {
      return {
        status: "unsupported",
        discountPercent: null,
        stacksWithCaching: false,
        savingsUsd: 0,
        realTimeRequests: workload.requestsPerMonth,
        batchRequests: 0,
        explanation: `${baselineRates.displayName} does not support discounted Batch API pricing.`,
        warnings: [],
      };
    }
    const fullBatchCost = calculateBatchSliceCostUsd(
      workload.requestsPerMonth,
      workload.avgInputTokens,
      workload.avgOutputTokens,
      baselineRates
    );
    const batchSavings =
      fullBatchCost !== null
        ? Math.max(0, batchFraction * (baselineMonthlyCostUsd - fullBatchCost))
        : 0;
    if (baselineRates.batchDiscountPercent === 0 || batchSavings === 0) {
      return {
        status: "zero_discount",
        discountPercent: 0,
        stacksWithCaching: baselineRates.batchStacksWithCaching,
        savingsUsd: 0,
        realTimeRequests,
        batchRequests,
        explanation: `${baselineRates.displayName} Batch endpoint charges standard rates (0% discount).`,
        warnings: [],
      };
    }
    return {
      status: "applied",
      discountPercent: baselineRates.batchDiscountPercent,
      stacksWithCaching: baselineRates.batchStacksWithCaching,
      savingsUsd: batchSavings,
      realTimeRequests,
      batchRequests,
      explanation: `Standalone batch discount on ${workload.batchableRequestsPercentage}% of ${baselineRates.displayName} traffic.`,
      warnings: [],
    };
  })();

  const routingConfig = resolveRoutingSplitDisclosure(options);

  const standaloneRouting: ModelRoutingResult = (() => {
    if (!baselineModel || baselineMonthlyCostUsd === null) {
      return {
        status: "pricing_unavailable",
        complexModelId: baselineModel?.id ?? null,
        simpleModelId: null,
        split: routingConfig.split,
        savingsUsd: 0,
        explanation: `Baseline pricing unavailable for ${workload.model}.`,
        warnings: [],
      };
    }
    if (!routingConfig.enabled || routingConfig.split.simplePercentage === 0) {
      return {
        status: "disabled",
        complexModelId: baselineModel.id,
        simpleModelId: null,
        split: routingConfig.split,
        savingsUsd: 0,
        explanation: "Model routing disabled or simple split set to 0%.",
        warnings: [],
      };
    }
    if (workload.qualityRequirement === "must-stay-frontier") {
      return {
        status: "not_applicable",
        complexModelId: baselineModel.id,
        simpleModelId: null,
        split: routingConfig.split,
        savingsUsd: 0,
        explanation:
          "Model routing to compact models is disabled when Must stay frontier is selected.",
        warnings: [],
      };
    }
    const secondary = selectRoutingSecondaryModel({
      workload,
      primaryModel: baselineModel,
      primaryCostUsd: baselineMonthlyCostUsd,
      selection,
      options,
    });
    if (!secondary.secondaryModel || secondary.secondaryFullCostUsd === null) {
      return {
        status: "already_cheapest",
        complexModelId: baselineModel.id,
        simpleModelId: null,
        split: routingConfig.split,
        savingsUsd: 0,
        explanation: `${baselineModel.displayName} has no cheaper suitable secondary routing model.`,
        warnings: secondary.warnings,
      };
    }
    const simpleShare = routingConfig.split.simplePercentage / 100;
    const savingsUsd =
      simpleShare * (baselineMonthlyCostUsd - secondary.secondaryFullCostUsd);
    return {
      status: "applied",
      complexModelId: baselineModel.id,
      simpleModelId: secondary.secondaryModel.id,
      split: routingConfig.split,
      savingsUsd,
      explanation: `Routing ${routingConfig.split.simplePercentage}% of requests from ${baselineModel.displayName} to ${secondary.secondaryModel.displayName}. ${routingConfig.split.disclosure}`,
      warnings: secondary.warnings,
    };
  })();

  const standaloneCommitted = evaluateCommittedCapacityOnSpend({
    eligibleSpendUsd: baselineMonthlyCostUsd,
    supported: baselineRates?.committedCapacitySupported ?? false,
    options,
  });

  // ---------------------------------------------------------------------------
  // Sequential Combined Optimization Pipeline (Zero Double-Counting)
  // Step 1 (Downgrade) -> Step 2 (Routing) -> Step 3 (Caching) -> Step 4 (Batch) -> Step 5 (Committed Capacity)
  // ---------------------------------------------------------------------------
  const activeModel = downgradeEval.activeModel;
  const activeRates = downgradeEval.activeRates;
  const activeStandardCostUsd = downgradeEval.activeStandardCostUsd;

  if (
    downgradeEval.result.status === "no_eligible_model" ||
    !activeModel ||
    !activeRates ||
    activeStandardCostUsd === null ||
    activeRates.exceedsContextWindow
  ) {
    const pipelineStatus =
      downgradeEval.result.status === "no_eligible_model"
        ? "no_eligible_model"
        : "pricing_unavailable";
    const fallbackPipelineRouting: ModelRoutingResult = {
      status: "no_eligible_secondary",
      complexModelId: null,
      simpleModelId: null,
      split: routingConfig.split,
      savingsUsd: 0,
      explanation:
        "Optimization pipeline stopped because no eligible context-compatible model qualifies.",
      warnings: [],
    };
    const fallbackPipelineCaching: CachingCostResult = {
      status: "pricing_unavailable",
      isGuaranteed: false,
      ttlTierUsed: null,
      uncachedCostUsd: null,
      netCachedCostUsd: null,
      savingsUsd: 0,
      missingAssumptions: [],
      breakdown: null,
      explanation:
        "Caching optimization skipped because no eligible target model qualifies.",
      warnings: [],
    };
    const fallbackPipelineBatch: BatchCostResult = {
      status: "pricing_unavailable",
      discountPercent: null,
      stacksWithCaching: false,
      savingsUsd: 0,
      realTimeRequests: 0,
      batchRequests: 0,
      explanation:
        "Batch optimization skipped because no eligible target model qualifies.",
      warnings: [],
    };
    const fallbackPipelineCommitted = evaluateCommittedCapacityOnSpend({
      eligibleSpendUsd: null,
      supported: false,
      options,
    });

    const baselineLineItem: CalculationLineItem = {
      label: "Baseline monthly cost",
      formula: `${workload.requestsPerMonth.toLocaleString()} reqs × (${workload.avgInputTokens.toLocaleString()} in @ $${baselineRates?.standardInputPerMillion ?? "—"}/M + ${workload.avgOutputTokens.toLocaleString()} out @ $${baselineRates?.standardOutputPerMillion ?? "—"}/M)`,
      amountUsd: baselineMonthlyCostUsd,
      note:
        baselineMonthlyCostUsd === null
          ? `Pricing unavailable for ${workload.model}; missing pricing is never treated as $0.`
          : baselineRates?.exceedsContextWindow
            ? `Baseline model exceeds its context window; catalogue rate shown separately only.`
            : undefined,
    };

    return {
      workload,
      asOfDate,
      baselineStatus,
      baselineMonthlyCostUsd,
      baselineRates,
      selectionResult: selection.selectionResult,
      standaloneLevers: {
        isAdditive: false,
        downgrade: downgradeEval.result,
        routing: standaloneRouting,
        caching: standaloneCaching,
        batch: standaloneBatch,
        committedCapacity: standaloneCommitted,
      },
      combinedPipeline: {
        status: pipelineStatus,
        isAdditive: true,
        downgrade: downgradeEval.result,
        routing: fallbackPipelineRouting,
        caching: fallbackPipelineCaching,
        batch: fallbackPipelineBatch,
        committedCapacity: fallbackPipelineCommitted,
        optimizedMonthlyCostUsd: null,
        totalMonthlySavingsUsd: null,
        totalSavingsPercentage: null,
      },
      explanations: [
        baselineLineItem,
        {
          label: "Combined optimization pipeline",
          formula: pipelineStatus,
          amountUsd: null,
          note:
            downgradeEval.result.explanation ||
            "No eligible candidate model satisfies workload constraints.",
        },
      ],
      warnings: dedupeStrings(warnings),
    };
  }

  // Step 2: Model Routing on post-downgrade model (disjoint slices)
  const pipelineRouting: ModelRoutingResult = (() => {
    if (!routingConfig.enabled || routingConfig.split.simplePercentage === 0) {
      return {
        status: "disabled",
        complexModelId: activeModel.id,
        simpleModelId: null,
        split: routingConfig.split,
        savingsUsd: 0,
        explanation: "Model routing disabled or simple split set to 0%.",
        warnings: [],
      };
    }
    if (workload.qualityRequirement === "must-stay-frontier") {
      return {
        status: "not_applicable",
        complexModelId: activeModel.id,
        simpleModelId: null,
        split: routingConfig.split,
        savingsUsd: 0,
        explanation:
          "Model routing is skipped under Must stay frontier to preserve 100% frontier execution.",
        warnings: [],
      };
    }

    const secondary = selectRoutingSecondaryModel({
      workload,
      primaryModel: activeModel,
      primaryCostUsd: activeStandardCostUsd,
      selection,
      options,
    });

    if (!secondary.secondaryModel || secondary.secondaryFullCostUsd === null) {
      return {
        status: "already_cheapest",
        complexModelId: activeModel.id,
        simpleModelId: null,
        split: routingConfig.split,
        savingsUsd: 0,
        explanation: `${activeModel.displayName} is already the cheapest suitable model; no secondary routing split needed.`,
        warnings: secondary.warnings,
      };
    }

    const simpleShare = routingConfig.split.simplePercentage / 100;
    const savingsUsd =
      simpleShare * (activeStandardCostUsd - secondary.secondaryFullCostUsd);

    return {
      status: "applied",
      complexModelId: activeModel.id,
      simpleModelId: secondary.secondaryModel.id,
      split: routingConfig.split,
      savingsUsd,
      explanation: `Routes ${routingConfig.split.simplePercentage}% of requests to ${secondary.secondaryModel.displayName} while keeping ${routingConfig.split.complexPercentage}% on ${activeModel.displayName}. ${routingConfig.split.disclosure}`,
      warnings: secondary.warnings,
    };
  })();

  warnings.push(...pipelineRouting.warnings);

  const sliceConfigs: {
    role: "primary" | "simple-routed";
    weight: number;
    model: typeof activeModel;
    rates: typeof activeRates;
  }[] = [];

  if (
    pipelineRouting.status === "applied" &&
    pipelineRouting.simpleModelId !== null
  ) {
    const simpleModel = selection.contextCompatibleCatalog.find(
      (m) => m.id === pipelineRouting.simpleModelId
    )!;
    const simpleRates = selection.ratesByModelId.get(simpleModel.id)!;
    const simpleWeight = pipelineRouting.split.simplePercentage / 100;
    const complexWeight = 1 - simpleWeight;

    if (complexWeight > 0) {
      sliceConfigs.push({
        role: "primary",
        weight: complexWeight,
        model: activeModel,
        rates: activeRates,
      });
    }
    if (simpleWeight > 0) {
      sliceConfigs.push({
        role: "simple-routed",
        weight: simpleWeight,
        model: simpleModel,
        rates: simpleRates,
      });
    }
  } else {
    sliceConfigs.push({
      role: "primary",
      weight: 1,
      model: activeModel,
      rates: activeRates,
    });
  }

  const slices: EvaluatedSliceState[] = sliceConfigs.map((cfg) =>
    evaluateSlicePipeline({
      role: cfg.role,
      sliceCount: sliceConfigs.length,
      weight: cfg.weight,
      workload,
      model: cfg.model,
      rates: cfg.rates,
      options,
    })
  );

  // Step 3 & Step 4 aggregated cleanly across disjoint slices
  const pipelineCaching = combineSliceCachingResults(
    slices,
    workload.requestsPerMonth
  );
  const pipelineBatch = combineSliceBatchResults(slices);
  warnings.push(...pipelineCaching.warnings, ...pipelineBatch.warnings);

  // Step 5: Committed Capacity on eligible post-batch residual spend
  const eligibleCommittedSpend = slices.reduce(
    (sum, s) =>
      sum + (s.rates.committedCapacitySupported ? s.costAfterBatchUsd : 0),
    0
  );
  const anyCommittedSupported = slices.some(
    (s) => s.rates.committedCapacitySupported
  );
  const pipelineCommitted = evaluateCommittedCapacityOnSpend({
    eligibleSpendUsd: anyCommittedSupported ? eligibleCommittedSpend : 0,
    supported: anyCommittedSupported,
    options,
  });
  if (anyCommittedSupported && slices.length > 1) {
    pipelineCommitted.explanation = `${pipelineCommitted.explanation} Applied only to committed-capacity-eligible slices.`;
  }

  const totalCostAfterBatchUsd = slices.reduce(
    (sum, s) => sum + s.costAfterBatchUsd,
    0
  );
  const optimizedMonthlyCostUsd =
    totalCostAfterBatchUsd - pipelineCommitted.savingsUsd;

  const totalMonthlySavingsUsd =
    baselineMonthlyCostUsd !== null
      ? baselineMonthlyCostUsd - optimizedMonthlyCostUsd
      : null;

  const totalSavingsPercentage =
    baselineMonthlyCostUsd !== null &&
    baselineMonthlyCostUsd > 0 &&
    totalMonthlySavingsUsd !== null
      ? (totalMonthlySavingsUsd / baselineMonthlyCostUsd) * 100
      : null;

  const explanations: CalculationLineItem[] = [
    {
      label: "Baseline monthly cost",
      formula: `${workload.requestsPerMonth.toLocaleString()} reqs × (${workload.avgInputTokens.toLocaleString()} in @ $${baselineRates?.standardInputPerMillion ?? "—"}/M + ${workload.avgOutputTokens.toLocaleString()} out @ $${baselineRates?.standardOutputPerMillion ?? "—"}/M)`,
      amountUsd: baselineMonthlyCostUsd,
      note:
        baselineMonthlyCostUsd === null
          ? "Baseline pricing unavailable."
          : undefined,
    },
    {
      label: "Step 1 — Model downgrade",
      formula:
        downgradeEval.result.recommendedModelId !== null
          ? `${workload.model} -> ${downgradeEval.result.recommendedModelId}`
          : "No eligible candidate",
      amountUsd:
        downgradeEval.result.status === "pricing_unavailable"
          ? null
          : downgradeEval.result.savingsUsd,
      note: downgradeEval.result.explanation,
    },
    {
      label: "Step 2 — Model routing split",
      formula:
        pipelineRouting.status === "applied"
          ? `${pipelineRouting.split.complexPercentage}% ${pipelineRouting.complexModelId} / ${pipelineRouting.split.simplePercentage}% ${pipelineRouting.simpleModelId}`
          : "Single model (0% split)",
      amountUsd: pipelineRouting.savingsUsd,
      note: pipelineRouting.explanation,
    },
    {
      label: "Step 3 — Prompt caching",
      formula: `${workload.repeatedPrefixPercentage}% repeated prefix (${pipelineCaching.status})`,
      amountUsd: pipelineCaching.savingsUsd,
      note: pipelineCaching.explanation,
    },
    {
      label: "Step 4 — Batch processing",
      formula: `${workload.batchableRequestsPercentage}% batchable (${pipelineBatch.status})`,
      amountUsd: pipelineBatch.savingsUsd,
      note: pipelineBatch.explanation,
    },
    {
      label: "Step 5 — Committed capacity",
      formula:
        pipelineCommitted.status === "applied"
          ? `${(pipelineCommitted.discountRate * 100).toFixed(0)}% flat assumption on eligible residual`
          : pipelineCommitted.status,
      amountUsd: pipelineCommitted.savingsUsd,
      note: pipelineCommitted.explanation,
    },
  ];

  return {
    workload,
    asOfDate,
    baselineStatus,
    baselineMonthlyCostUsd,
    baselineRates,
    selectionResult: selection.selectionResult,
    standaloneLevers: {
      isAdditive: false,
      downgrade: downgradeEval.result,
      routing: standaloneRouting,
      caching: standaloneCaching,
      batch: standaloneBatch,
      committedCapacity: standaloneCommitted,
    },
    combinedPipeline: {
      status: "ok",
      isAdditive: true,
      downgrade: downgradeEval.result,
      routing: pipelineRouting,
      caching: pipelineCaching,
      batch: pipelineBatch,
      committedCapacity: pipelineCommitted,
      optimizedMonthlyCostUsd,
      totalMonthlySavingsUsd,
      totalSavingsPercentage,
    },
    explanations,
    warnings: dedupeStrings(warnings),
  };
}

/**
 * Analyzes and aggregates multiple workload lines into a deterministic monthly
 * portfolio summary without intermediate rounding.
 */
export function analyzeWorkloadPortfolio(
  workloads: readonly WorkloadConfig[],
  options: CostCalculationOptions = {}
): PortfolioCostSummary {
  const { asOfDate } = resolveAsOfDate({
    asOfDate: options.asOfDate,
    nodeEnv: options.nodeEnv,
  });
  const analyses = workloads.map((workload) =>
    analyzeWorkloadCosts(workload, options)
  );

  const pricedAnalyses = analyses.filter(
    (item) =>
      item.baselineStatus === "ok" &&
      item.baselineMonthlyCostUsd !== null &&
      item.combinedPipeline.status === "ok" &&
      item.combinedPipeline.optimizedMonthlyCostUsd !== null
  );

  const pricedWorkloadCount = pricedAnalyses.length;
  const unpricedWorkloadCount = analyses.length - pricedWorkloadCount;

  const totalBaselineMonthlyCostUsd =
    pricedWorkloadCount > 0
      ? pricedAnalyses.reduce(
          (sum, item) => sum + item.baselineMonthlyCostUsd!,
          0
        )
      : null;

  const totalOptimizedMonthlyCostUsd =
    pricedWorkloadCount > 0
      ? pricedAnalyses.reduce(
          (sum, item) => sum + item.combinedPipeline.optimizedMonthlyCostUsd!,
          0
        )
      : null;

  const totalMonthlySavingsUsd =
    totalBaselineMonthlyCostUsd !== null &&
    totalOptimizedMonthlyCostUsd !== null
      ? totalBaselineMonthlyCostUsd - totalOptimizedMonthlyCostUsd
      : null;

  const totalSavingsPercentage =
    totalBaselineMonthlyCostUsd !== null &&
    totalBaselineMonthlyCostUsd > 0 &&
    totalMonthlySavingsUsd !== null
      ? (totalMonthlySavingsUsd / totalBaselineMonthlyCostUsd) * 100
      : null;

  const pipelineLeverTotalsUsd = {
    downgrade: pricedAnalyses.reduce(
      (sum, item) => sum + item.combinedPipeline.downgrade.savingsUsd,
      0
    ),
    routing: pricedAnalyses.reduce(
      (sum, item) => sum + item.combinedPipeline.routing.savingsUsd,
      0
    ),
    caching: pricedAnalyses.reduce(
      (sum, item) => sum + item.combinedPipeline.caching.savingsUsd,
      0
    ),
    batch: pricedAnalyses.reduce(
      (sum, item) => sum + item.combinedPipeline.batch.savingsUsd,
      0
    ),
    committedCapacity: pricedAnalyses.reduce(
      (sum, item) => sum + item.combinedPipeline.committedCapacity.savingsUsd,
      0
    ),
  };

  const warnings = dedupeStrings(analyses.flatMap((item) => item.warnings));
  if (unpricedWorkloadCount > 0) {
    warnings.push(
      `${unpricedWorkloadCount} workload(s) could not be included in portfolio savings totals (missing pricing or no eligible replacement).`
    );
  }

  return {
    asOfDate,
    workloads: analyses,
    pricedWorkloadCount,
    unpricedWorkloadCount,
    totalBaselineMonthlyCostUsd,
    totalOptimizedMonthlyCostUsd,
    totalMonthlySavingsUsd,
    totalSavingsPercentage,
    pipelineLeverTotalsUsd,
    warnings,
  };
}
