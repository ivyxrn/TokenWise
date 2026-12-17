import { selectCandidateModelsForWorkload } from "@/lib/model-selection";
import {
  calculateBatchSliceCostUsd,
  calculateStandardSliceCostUsd,
  evaluateCachingOnSlice,
  type SelectionWithCostsResult,
} from "@/lib/cost-engine/model-cost";
import {
  ASSUMED_COMMITTED_CAPACITY_DISCOUNT_RATE,
  DEFAULT_ROUTING_SIMPLE_PERCENTAGE,
  type BatchCostResult,
  type CachingCostResult,
  type CommittedCapacityResult,
  type CostCalculationOptions,
  type EffectiveModelRates,
  type ExplicitCacheAssumptions,
  type ModelDowngradeResult,
  type RoutingSplitDisclosure,
  type SliceCacheAssumptions,
} from "@/types/cost-engine";
import type { CatalogModel } from "@/types/model-catalog";
import type { WorkloadConfig } from "@/types/workload";

export interface EvaluatedSliceState {
  role: "primary" | "simple-routed";
  weight: number;
  requestsPerMonth: number;
  model: CatalogModel;
  rates: EffectiveModelRates;
  standardCostUsd: number;
  costAfterCachingUsd: number;
  costAfterBatchUsd: number;
  cachingResult: CachingCostResult;
  batchResult: BatchCostResult;
}

export function resolveRoutingSplitDisclosure(
  options: CostCalculationOptions
): { enabled: boolean; split: RoutingSplitDisclosure } {
  const enabled = options.routing?.enabled ?? true;
  const rawSimple = options.routing?.simpleTrafficPercentage;
  const isDefaultAssumedSplit =
    typeof rawSimple !== "number" || !Number.isFinite(rawSimple);
  const clampedSimple = isDefaultAssumedSplit
    ? DEFAULT_ROUTING_SIMPLE_PERCENTAGE
    : Math.min(100, Math.max(0, rawSimple));
  const complexPercentage = 100 - clampedSimple;

  const disclosure = isDefaultAssumedSplit
    ? `Assumes ${clampedSimple}% simple / ${complexPercentage}% complex request split (actual workload complexity distribution is not measured).`
    : `Configured ${clampedSimple}% simple / ${complexPercentage}% complex request split assumption.`;

  return {
    enabled,
    split: {
      simplePercentage: clampedSimple,
      complexPercentage,
      isDefaultAssumedSplit,
      disclosure,
    },
  };
}

/**
 * Resolves explicit cache assumptions for a routing slice without duplicating
 * global write counts or storage hours across multiple models.
 */
export function resolveSliceCacheAssumptions(params: {
  modelId: string;
  role: "primary" | "simple-routed";
  sliceCount: number;
  weight: number;
  rates: EffectiveModelRates;
  cacheAssumptions?: ExplicitCacheAssumptions;
}): { assumptions: SliceCacheAssumptions | undefined; warning: string | null } {
  const { modelId, role, sliceCount, weight, rates, cacheAssumptions } = params;
  if (!cacheAssumptions) {
    return { assumptions: undefined, warning: null };
  }

  const roleOverride =
    role === "primary"
      ? cacheAssumptions.byRoutingRole?.primary
      : cacheAssumptions.byRoutingRole?.simpleRouted;
  if (roleOverride) {
    return { assumptions: roleOverride, warning: null };
  }

  const modelOverride = cacheAssumptions.byModelId?.[modelId];
  if (modelOverride) {
    return { assumptions: modelOverride, warning: null };
  }

  if (sliceCount <= 1 || weight >= 1) {
    return {
      assumptions: {
        ttlTier: cacheAssumptions.ttlTier,
        cacheWritesPerMonth: cacheAssumptions.cacheWritesPerMonth,
        storageHoursPerMonth: cacheAssumptions.storageHoursPerMonth,
      },
      warning: null,
    };
  }

  const allocatedWrites =
    typeof cacheAssumptions.cacheWritesPerMonth === "number" &&
    Number.isFinite(cacheAssumptions.cacheWritesPerMonth)
      ? cacheAssumptions.cacheWritesPerMonth * weight
      : undefined;
  const allocatedStorage =
    typeof cacheAssumptions.storageHoursPerMonth === "number" &&
    Number.isFinite(cacheAssumptions.storageHoursPerMonth)
      ? cacheAssumptions.storageHoursPerMonth * weight
      : undefined;

  const needsFeeAssumptions =
    rates.cachingSupported &&
    (rates.cachingMode === "explicit" ||
      rates.cacheWritePerMillion !== null ||
      rates.cacheStoragePerMillionPerHour !== null);

  const warning =
    needsFeeAssumptions &&
    (allocatedWrites !== undefined || allocatedStorage !== undefined)
      ? `Allocated global cache assumptions proportionally by routing share (${(weight * 100).toFixed(0)}% for ${rates.displayName}) so total writes and storage never exceed global assumptions.`
      : null;

  return {
    assumptions: {
      ttlTier: cacheAssumptions.ttlTier,
      cacheWritesPerMonth: allocatedWrites,
      storageHoursPerMonth: allocatedStorage,
    },
    warning,
  };
}

/**
 * Resolves Lever 1 (Model Downgrade) from selection candidates while keeping
 * baseline models strictly separate from frontier requirements.
 * Never falls back to an ineligible or context-overflowing baseline model.
 */
export function evaluateDowngradeLever(params: {
  workload: WorkloadConfig;
  baselineModel: CatalogModel | undefined;
  baselineCostUsd: number | null;
  selection: SelectionWithCostsResult;
}): {
  result: ModelDowngradeResult;
  activeModel: CatalogModel | undefined;
  activeRates: EffectiveModelRates | undefined;
  activeStandardCostUsd: number | null;
  warnings: string[];
} {
  const { workload, baselineModel, baselineCostUsd, selection } = params;
  const { selectionResult, ratesByModelId } = selection;
  const warnings: string[] = [];

  if (
    selectionResult.status === "no_eligible_model" ||
    selectionResult.candidates.length === 0
  ) {
    if (baselineModel && ratesByModelId.get(baselineModel.id)?.exceedsContextWindow) {
      warnings.push(
        `Workload (${(workload.avgInputTokens + workload.avgOutputTokens).toLocaleString()} total tokens/request) exceeds ${baselineModel.displayName}'s context window and no eligible replacement model satisfies the requirement.`
      );
    }
    return {
      result: {
        status: "no_eligible_model",
        baselineModelId: workload.model,
        recommendedModelId: null,
        recommendedModelDisplayName: null,
        isPreviewRecommendation: false,
        previewWarning: null,
        savingsUsd: 0,
        explanation:
          selectionResult.reason ??
          "No eligible candidate model satisfies task suitability, context window, and quality requirements.",
      },
      activeModel: undefined,
      activeRates: undefined,
      activeStandardCostUsd: null,
      warnings,
    };
  }

  let chosen = selectionResult.candidates[0];
  if (
    workload.qualityRequirement !== "must-stay-frontier" &&
    baselineCostUsd !== null
  ) {
    const cheaperCandidate = selectionResult.candidates.find(
      (candidate) =>
        candidate.estimatedCostUsd !== null &&
        candidate.estimatedCostUsd < baselineCostUsd
    );
    if (!cheaperCandidate) {
      // Only keep baseline if baseline itself fits context window and is eligible;
      // otherwise switch to best eligible candidate.
      const baselineRates = baselineModel
        ? ratesByModelId.get(baselineModel.id)
        : undefined;
      if (baselineModel && baselineRates && !baselineRates.exceedsContextWindow) {
        return {
          result: {
            status: "already_optimal",
            baselineModelId: workload.model,
            recommendedModelId: workload.model,
            recommendedModelDisplayName: baselineModel.displayName,
            isPreviewRecommendation: baselineModel.availability === "preview",
            previewWarning: null,
            savingsUsd: 0,
            explanation: `${baselineModel.displayName} is already at least as cost-effective as eligible candidates for the "${workload.qualityRequirement}" policy.`,
          },
          activeModel: baselineModel,
          activeRates: baselineRates,
          activeStandardCostUsd: baselineCostUsd,
          warnings,
        };
      }
    } else {
      chosen = cheaperCandidate;
    }
  }

  const chosenRates = ratesByModelId.get(chosen.model.id);
  const chosenCost = chosen.estimatedCostUsd;

  if (chosen.isPreview && chosen.warning) {
    warnings.push(
      chosen.availabilityNote
        ? `${chosen.warning} (${chosen.availabilityNote})`
        : chosen.warning
    );
  }

  if (chosen.model.id === workload.model) {
    return {
      result: {
        status: "already_optimal",
        baselineModelId: workload.model,
        recommendedModelId: chosen.model.id,
        recommendedModelDisplayName: chosen.model.displayName,
        isPreviewRecommendation: chosen.isPreview,
        previewWarning: chosen.warning,
        savingsUsd: 0,
        explanation: `${chosen.model.displayName} is already the highest-ranked eligible model under "${workload.qualityRequirement}".`,
      },
      activeModel: chosen.model,
      activeRates: chosenRates,
      activeStandardCostUsd: chosenCost,
      warnings,
    };
  }

  if (baselineCostUsd === null || chosenCost === null) {
    return {
      result: {
        status: "pricing_unavailable",
        baselineModelId: workload.model,
        recommendedModelId: chosen.model.id,
        recommendedModelDisplayName: chosen.model.displayName,
        isPreviewRecommendation: chosen.isPreview,
        previewWarning: chosen.warning,
        savingsUsd: 0,
        explanation: `Recommended migrating to ${chosen.model.displayName}; baseline pricing for ${workload.model} is unavailable so monetary downgrade delta cannot be computed.`,
      },
      activeModel: chosen.model,
      activeRates: chosenRates,
      activeStandardCostUsd: chosenCost,
      warnings,
    };
  }

  const delta = baselineCostUsd - chosenCost;
  if (delta < 0) {
    const isFrontierCompliance =
      workload.qualityRequirement === "must-stay-frontier";
    warnings.push(
      isFrontierCompliance
        ? `Frontier compliance upgrade: moving from non-frontier baseline ${workload.model} to ${chosen.model.displayName} increases standard monthly spend by $${Math.abs(delta).toFixed(2)}.`
        : `Recommended migration to ${chosen.model.displayName} increases standard monthly spend by $${Math.abs(delta).toFixed(2)}.`
    );
    return {
      result: {
        status: isFrontierCompliance ? "compliance_upgrade" : "applied",
        baselineModelId: workload.model,
        recommendedModelId: chosen.model.id,
        recommendedModelDisplayName: chosen.model.displayName,
        isPreviewRecommendation: chosen.isPreview,
        previewWarning: chosen.warning,
        savingsUsd: delta,
        explanation: isFrontierCompliance
          ? `Frontier compliance upgrade from ${baselineModel?.displayName ?? workload.model} to ${chosen.model.displayName} (${chosen.suitability} for ${workload.taskType}) adjusts standard monthly spend from $${baselineCostUsd.toFixed(2)} to $${chosenCost.toFixed(2)}.`
          : `Migrating from ${baselineModel?.displayName ?? workload.model} to ${chosen.model.displayName} adjusts standard monthly spend from $${baselineCostUsd.toFixed(2)} to $${chosenCost.toFixed(2)}.`,
      },
      activeModel: chosen.model,
      activeRates: chosenRates,
      activeStandardCostUsd: chosenCost,
      warnings,
    };
  }

  return {
    result: {
      status: "applied",
      baselineModelId: workload.model,
      recommendedModelId: chosen.model.id,
      recommendedModelDisplayName: chosen.model.displayName,
      isPreviewRecommendation: chosen.isPreview,
      previewWarning: chosen.warning,
      savingsUsd: delta,
      explanation: `Switching from ${baselineModel?.displayName ?? workload.model} to ${chosen.model.displayName} (${chosen.suitability} for ${workload.taskType}) changes baseline monthly spend from $${baselineCostUsd.toFixed(2)} to $${chosenCost.toFixed(2)}.`,
    },
    activeModel: chosen.model,
    activeRates: chosenRates,
    activeStandardCostUsd: chosenCost,
    warnings,
  };
}

/**
 * Finds the cheapest eligible secondary model for routing simple traffic,
 * respecting context window, availability, and frontier guardrails.
 */
export function selectRoutingSecondaryModel(params: {
  workload: WorkloadConfig;
  primaryModel: CatalogModel;
  primaryCostUsd: number;
  selection: SelectionWithCostsResult;
  options: CostCalculationOptions;
}): {
  secondaryModel: CatalogModel | null;
  secondaryFullCostUsd: number | null;
  warnings: string[];
} {
  const { workload, primaryModel, primaryCostUsd, selection, options } = params;
  const warnings: string[] = [];

  if (workload.qualityRequirement === "must-stay-frontier") {
    return { secondaryModel: null, secondaryFullCostUsd: null, warnings };
  }

  const cheapestPool = selectCandidateModelsForWorkload({
    taskType: workload.taskType,
    qualityRequirement: "cheapest-that-works",
    catalog: selection.contextCompatibleCatalog,
    baselineModelId: workload.model,
    allowPreview: options.allowPreviewModels,
    enterpriseAccess: options.enterpriseAccess,
    estimatedCostsByModelId: selection.estimatedCostsByModelId,
  });

  if (cheapestPool.status !== "ok" || cheapestPool.candidates.length === 0) {
    return { secondaryModel: null, secondaryFullCostUsd: null, warnings };
  }

  const candidate = cheapestPool.candidates.find(
    (item) =>
      item.model.id !== primaryModel.id &&
      item.estimatedCostUsd !== null &&
      item.estimatedCostUsd < primaryCostUsd
  );

  if (!candidate || candidate.estimatedCostUsd === null) {
    return { secondaryModel: null, secondaryFullCostUsd: null, warnings };
  }

  if (candidate.isPreview && candidate.warning) {
    warnings.push(
      `Routed simple-tier candidate ${candidate.model.displayName}: ${candidate.warning}`
    );
  }

  return {
    secondaryModel: candidate.model,
    secondaryFullCostUsd: candidate.estimatedCostUsd,
    warnings,
  };
}

/**
 * Evaluates batch processing savings incrementally on top of a slice's
 * post-caching cost:
 * - Stacked batch: scales input/cache-read/cache-write by batchInput/standardInput
 *   and output by batchOutput/standardOutput separately, never discounting fixed storage.
 * - Non-stacking batch: separates variable per-request costs from fixed monthly
 *   cache write/storage costs so fixed fees required by remaining real-time
 *   traffic are preserved instead of proportionally prorated away.
 */
export function evaluateBatchOnSlice(params: {
  workload: WorkloadConfig;
  requestsInSlice: number;
  rates: EffectiveModelRates;
  standardCostUsd: number;
  cachingResult: CachingCostResult;
  sliceCacheAssumptions?: SliceCacheAssumptions;
}): { result: BatchCostResult; costAfterBatchUsd: number } {
  const {
    workload,
    requestsInSlice,
    rates,
    standardCostUsd,
    cachingResult,
    sliceCacheAssumptions,
  } = params;

  const cachingApplied =
    cachingResult.status === "applied" &&
    cachingResult.breakdown !== null &&
    cachingResult.netCachedCostUsd !== null;
  const costAfterCachingUsd = cachingApplied
    ? cachingResult.netCachedCostUsd!
    : standardCostUsd;

  const batchFraction = workload.batchableRequestsPercentage / 100;
  const batchRequests = requestsInSlice * batchFraction;
  const realTimeRequests = requestsInSlice - batchRequests;
  const warnings: string[] = [];

  if (batchFraction <= 0 || requestsInSlice <= 0) {
    return {
      result: {
        status: "not_applicable",
        discountPercent: rates.batchDiscountPercent,
        stacksWithCaching: rates.batchStacksWithCaching,
        savingsUsd: 0,
        realTimeRequests,
        batchRequests,
        explanation:
          "No requests marked batchable (0%); batch savings are $0.00.",
        warnings,
      },
      costAfterBatchUsd: costAfterCachingUsd,
    };
  }

  if (
    !rates.batchSupported ||
    rates.batchInputPerMillion === null ||
    rates.batchOutputPerMillion === null
  ) {
    return {
      result: {
        status: "unsupported",
        discountPercent: null,
        stacksWithCaching: false,
        savingsUsd: 0,
        realTimeRequests: requestsInSlice,
        batchRequests: 0,
        explanation: `${rates.displayName} does not support discounted Batch API pricing; batchable traffic runs at standard rates ($0.00 savings).`,
        warnings,
      },
      costAfterBatchUsd: costAfterCachingUsd,
    };
  }

  const fullSliceBatchCost = calculateBatchSliceCostUsd(
    requestsInSlice,
    workload.avgInputTokens,
    workload.avgOutputTokens,
    rates
  );
  const fullSliceStandardCost = calculateStandardSliceCostUsd(
    requestsInSlice,
    workload.avgInputTokens,
    workload.avgOutputTokens,
    rates
  );

  if (
    fullSliceBatchCost === null ||
    fullSliceStandardCost === null ||
    rates.standardInputPerMillion === null ||
    rates.standardOutputPerMillion === null
  ) {
    return {
      result: {
        status: "pricing_unavailable",
        discountPercent: rates.batchDiscountPercent,
        stacksWithCaching: rates.batchStacksWithCaching,
        savingsUsd: 0,
        realTimeRequests: requestsInSlice,
        batchRequests: 0,
        explanation: `Batch pricing could not be resolved for ${rates.displayName}.`,
        warnings,
      },
      costAfterBatchUsd: costAfterCachingUsd,
    };
  }

  const batchInputMatchesStd =
    rates.batchInputPerMillion === rates.standardInputPerMillion;
  const batchOutputMatchesStd =
    rates.batchOutputPerMillion === rates.standardOutputPerMillion;

  if ((batchInputMatchesStd && batchOutputMatchesStd) || rates.batchDiscountPercent === 0) {
    return {
      result: {
        status: "zero_discount",
        discountPercent: 0,
        stacksWithCaching: rates.batchStacksWithCaching,
        savingsUsd: 0,
        realTimeRequests,
        batchRequests,
        explanation: `${rates.displayName} supports a Batch endpoint at standard rates (0% discount), producing $0.00 batch savings.`,
        warnings,
      },
      costAfterBatchUsd: costAfterCachingUsd,
    };
  }

  if (rates.batchStackingWarning && workload.repeatedPrefixPercentage > 0) {
    warnings.push(rates.batchStackingWarning);
  }

  const inputBatchFactor =
    rates.standardInputPerMillion > 0
      ? rates.batchInputPerMillion / rates.standardInputPerMillion
      : 1;
  const outputBatchFactor =
    rates.standardOutputPerMillion > 0
      ? rates.batchOutputPerMillion / rates.standardOutputPerMillion
      : 1;

  if (rates.batchStacksWithCaching) {
    let savingsUsd = 0;
    if (cachingApplied && cachingResult.breakdown) {
      const {
        uncachedInputUsd,
        cachedReadUsd,
        cacheWriteUsd,
        outputUsd,
      } = cachingResult.breakdown;
      const inputAndCacheVariable =
        uncachedInputUsd + cachedReadUsd + cacheWriteUsd;
      // Component-wise batch discount: asymmetric input/output batch factors apply
      // strictly to variable/token charges; fixed monthly storage is never discounted.
      savingsUsd = Math.max(
        0,
        batchFraction *
          (inputAndCacheVariable * (1 - inputBatchFactor) +
            outputSideDiscount(outputUsd, outputBatchFactor))
      );
    } else {
      savingsUsd = Math.max(
        0,
        batchFraction * (fullSliceStandardCost - fullSliceBatchCost)
      );
    }

    return {
      result: {
        status: "applied",
        discountPercent: rates.batchDiscountPercent,
        stacksWithCaching: true,
        savingsUsd,
        realTimeRequests,
        batchRequests,
        explanation: `Applied component-wise Batch API discount on ${workload.batchableRequestsPercentage}% of requests (${rates.displayName} stacks batch discount with prompt caching without discounting storage fees).`,
        warnings,
      },
      costAfterBatchUsd: costAfterCachingUsd - savingsUsd,
    };
  }

  // Non-stacking: batch traffic pays uncached batch rates, while any remaining
  // real-time traffic keeps real-time caching WITH unprorated fixed write/storage fees.
  if (!cachingApplied) {
    const savingsUsd = Math.max(
      0,
      batchFraction * (fullSliceStandardCost - fullSliceBatchCost)
    );
    return {
      result: {
        status: "applied",
        discountPercent: rates.batchDiscountPercent,
        stacksWithCaching: false,
        savingsUsd,
        realTimeRequests,
        batchRequests,
        explanation: `Applied Batch API rates on ${workload.batchableRequestsPercentage}% of uncached traffic.`,
        warnings,
      },
      costAfterBatchUsd: costAfterCachingUsd - savingsUsd,
    };
  }

  let realTimeCost = 0;
  if (realTimeRequests > 0) {
    const rtCaching = evaluateCachingOnSlice({
      requestsPerMonth: realTimeRequests,
      avgInputTokens: workload.avgInputTokens,
      avgOutputTokens: workload.avgOutputTokens,
      repeatedPrefixPercentage: workload.repeatedPrefixPercentage,
      rates,
      cacheAssumptions: sliceCacheAssumptions,
    });
    const rtUncachedCost = (1 - batchFraction) * fullSliceStandardCost;
    realTimeCost =
      rtCaching.status === "applied" && rtCaching.netCachedCostUsd !== null
        ? rtCaching.netCachedCostUsd
        : rtUncachedCost;
  }

  const batchPortionUncachedBatchCost = batchFraction * fullSliceBatchCost;
  const combinedNonStackingCost = realTimeCost + batchPortionUncachedBatchCost;
  const incrementalSavings = Math.max(
    0,
    costAfterCachingUsd - combinedNonStackingCost
  );

  const explanation =
    incrementalSavings > 0
      ? `Applied Batch API rates on ${workload.batchableRequestsPercentage}% of requests without stacking prompt caching (preserving fixed cache storage/write overhead required by remaining real-time traffic).`
      : `Real-time prompt caching on ${rates.displayName} already saves at least as much as moving the batchable slice to non-stacking Batch API rates ($0.00 incremental batch savings).`;

  return {
    result: {
      status: "applied",
      discountPercent: rates.batchDiscountPercent,
      stacksWithCaching: false,
      savingsUsd: incrementalSavings,
      realTimeRequests,
      batchRequests,
      explanation,
      warnings,
    },
    costAfterBatchUsd: costAfterCachingUsd - incrementalSavings,
  };
}

function outputSideDiscount(outputUsd: number, outputBatchFactor: number): number {
  return outputUsd * (1 - outputBatchFactor);
}

/**
 * Evaluates a complete slice (primary or routed) across Caching -> Batch sequentially.
 */
export function evaluateSlicePipeline(params: {
  role: "primary" | "simple-routed";
  sliceCount: number;
  weight: number;
  workload: WorkloadConfig;
  model: CatalogModel;
  rates: EffectiveModelRates;
  options: CostCalculationOptions;
}): EvaluatedSliceState {
  const { role, sliceCount, weight, workload, model, rates, options } = params;
  const requestsPerMonth = workload.requestsPerMonth * weight;
  const standardCostUsd =
    calculateStandardSliceCostUsd(
      requestsPerMonth,
      workload.avgInputTokens,
      workload.avgOutputTokens,
      rates
    ) ?? 0;

  const { assumptions: sliceCacheAssumptions, warning: cacheAllocWarning } =
    resolveSliceCacheAssumptions({
      modelId: model.id,
      role,
      sliceCount,
      weight,
      rates,
      cacheAssumptions: options.cacheAssumptions,
    });

  const cachingResult = evaluateCachingOnSlice({
    requestsPerMonth,
    avgInputTokens: workload.avgInputTokens,
    avgOutputTokens: workload.avgOutputTokens,
    repeatedPrefixPercentage: workload.repeatedPrefixPercentage,
    rates,
    cacheAssumptions: sliceCacheAssumptions,
  });

  if (cacheAllocWarning) {
    cachingResult.warnings.push(cacheAllocWarning);
  }

  const costAfterCachingUsd =
    cachingResult.status === "applied" && cachingResult.netCachedCostUsd !== null
      ? cachingResult.netCachedCostUsd
      : standardCostUsd;

  const { result: batchResult, costAfterBatchUsd } = evaluateBatchOnSlice({
    workload,
    requestsInSlice: requestsPerMonth,
    rates,
    standardCostUsd,
    cachingResult,
    sliceCacheAssumptions,
  });

  return {
    role,
    weight,
    requestsPerMonth,
    model,
    rates,
    standardCostUsd,
    costAfterCachingUsd,
    costAfterBatchUsd,
    cachingResult,
    batchResult,
  };
}

export function evaluateCommittedCapacityOnSpend(params: {
  eligibleSpendUsd: number | null;
  supported: boolean;
  options: CostCalculationOptions;
}): CommittedCapacityResult {
  const enabled = params.options.committedCapacity?.enabled ?? false;
  const discountRate =
    params.options.committedCapacity?.discountRate ??
    ASSUMED_COMMITTED_CAPACITY_DISCOUNT_RATE;

  if (!enabled) {
    return {
      status: "disabled",
      isAssumedDiscount: true,
      discountRate,
      eligibleSpendUsd: params.eligibleSpendUsd,
      savingsUsd: 0,
      explanation:
        "Committed-capacity discount is disabled by default (assumed flat 20% applies only when enabled).",
    };
  }

  if (params.eligibleSpendUsd === null) {
    return {
      status: "pricing_unavailable",
      isAssumedDiscount: true,
      discountRate,
      eligibleSpendUsd: null,
      savingsUsd: 0,
      explanation:
        "Committed-capacity savings cannot be computed because underlying spend pricing is unavailable.",
    };
  }

  if (!params.supported) {
    return {
      status: "unsupported",
      isAssumedDiscount: true,
      discountRate,
      eligibleSpendUsd: 0,
      savingsUsd: 0,
      explanation:
        "Selected model(s) do not document committed-capacity / provisioned throughput support ($0.00 assumed savings).",
    };
  }

  const savingsUsd = Math.max(0, params.eligibleSpendUsd * discountRate);
  return {
    status: "applied",
    isAssumedDiscount: true,
    discountRate,
    eligibleSpendUsd: params.eligibleSpendUsd,
    savingsUsd,
    explanation: `Assumed flat ${(discountRate * 100).toFixed(0)}% committed-capacity discount applied to $${params.eligibleSpendUsd.toFixed(2)} of eligible residual spend (assumption only, not a verified provider quote).`,
  };
}
