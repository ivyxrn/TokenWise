import { MODEL_CATALOG } from "@/lib/model-catalog";
import {
  selectCandidateModelsForWorkload,
  type ModelSelectionResult,
} from "@/lib/model-selection";
import { resolveEffectiveModelRates } from "@/lib/cost-engine/pricing-resolver";
import type {
  CachingCostBreakdown,
  CachingCostResult,
  CostCalculationOptions,
  EffectiveModelRates,
  SliceCacheAssumptions,
} from "@/types/cost-engine";
import type { CatalogModel } from "@/types/model-catalog";
import type { WorkloadConfig } from "@/types/workload";

export const MIN_RECOMMENDED_CACHEABLE_PREFIX_TOKENS = 1024;

export interface SliceTrafficParams {
  requestsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  repeatedPrefixPercentage: number;
  rates: EffectiveModelRates;
  cacheAssumptions?: SliceCacheAssumptions;
}

/**
 * Calculates uncached, unbatched monthly USD cost for a request slice at the
 * resolved standard (or long-context) rates. Returns null when pricing is unavailable.
 */
export function calculateStandardSliceCostUsd(
  requestsPerMonth: number,
  avgInputTokens: number,
  avgOutputTokens: number,
  rates: EffectiveModelRates
): number | null {
  if (
    !rates.isPricingAvailable ||
    rates.standardInputPerMillion === null ||
    rates.standardOutputPerMillion === null
  ) {
    return null;
  }

  const inputMillions = (requestsPerMonth * avgInputTokens) / 1_000_000;
  const outputMillions = (requestsPerMonth * avgOutputTokens) / 1_000_000;

  return (
    inputMillions * rates.standardInputPerMillion +
    outputMillions * rates.standardOutputPerMillion
  );
}

/**
 * Calculates monthly USD cost for a request slice when sent through a Batch API.
 * Uses explicit batchInputPerMillion / batchOutputPerMillion rather than assuming
 * a fixed percentage discount from `batch.supported` alone.
 */
export function calculateBatchSliceCostUsd(
  requestsPerMonth: number,
  avgInputTokens: number,
  avgOutputTokens: number,
  rates: EffectiveModelRates
): number | null {
  if (
    !rates.batchSupported ||
    rates.batchInputPerMillion === null ||
    rates.batchOutputPerMillion === null
  ) {
    return calculateStandardSliceCostUsd(
      requestsPerMonth,
      avgInputTokens,
      avgOutputTokens,
      rates
    );
  }

  const inputMillions = (requestsPerMonth * avgInputTokens) / 1_000_000;
  const outputMillions = (requestsPerMonth * avgOutputTokens) / 1_000_000;

  return (
    inputMillions * rates.batchInputPerMillion +
    outputMillions * rates.batchOutputPerMillion
  );
}

/**
 * Evaluates prompt caching cost and savings on a single model slice.
 * Never fabricates cache write frequency or storage duration when explicit
 * caching rates require them; incomplete scenarios return `isGuaranteed: false`
 * and `savingsUsd: 0`.
 */
export function evaluateCachingOnSlice(
  params: SliceTrafficParams
): CachingCostResult {
  const {
    requestsPerMonth,
    avgInputTokens,
    avgOutputTokens,
    repeatedPrefixPercentage,
    rates,
    cacheAssumptions,
  } = params;

  const uncachedCostUsd = calculateStandardSliceCostUsd(
    requestsPerMonth,
    avgInputTokens,
    avgOutputTokens,
    rates
  );

  if (uncachedCostUsd === null) {
    return {
      status: "pricing_unavailable",
      isGuaranteed: false,
      ttlTierUsed: null,
      uncachedCostUsd: null,
      netCachedCostUsd: null,
      savingsUsd: 0,
      missingAssumptions: [],
      breakdown: null,
      explanation: `Standard pricing is unavailable for ${rates.displayName}; caching savings cannot be calculated.`,
      warnings: [],
    };
  }

  if (
    repeatedPrefixPercentage <= 0 ||
    avgInputTokens <= 0 ||
    requestsPerMonth <= 0
  ) {
    return {
      status: "not_applicable",
      isGuaranteed: true,
      ttlTierUsed: null,
      uncachedCostUsd,
      netCachedCostUsd: uncachedCostUsd,
      savingsUsd: 0,
      missingAssumptions: [],
      breakdown: null,
      explanation:
        "No repeated input prefix traffic configured (0%), so prompt caching savings are $0.00.",
      warnings: [],
    };
  }

  if (!rates.cachingSupported || rates.cachedInputPerMillion === null) {
    return {
      status: "unsupported",
      isGuaranteed: true,
      ttlTierUsed: null,
      uncachedCostUsd,
      netCachedCostUsd: uncachedCostUsd,
      savingsUsd: 0,
      missingAssumptions: [],
      breakdown: null,
      explanation: `${rates.displayName} does not publish supported prompt caching rates for this token configuration.`,
      warnings: [],
    };
  }

  if (rates.scheduledChangeStatus === "incomplete") {
    return {
      status: "incomplete_assumptions",
      isGuaranteed: false,
      ttlTierUsed: null,
      uncachedCostUsd,
      netCachedCostUsd: null,
      savingsUsd: 0,
      missingAssumptions: ["scheduledCacheTtlAndStorageRules"],
      breakdown: null,
      explanation: `A scheduled cache-write pricing transition applies on ${rates.asOfDate} for ${rates.displayName} without complete TTL/storage specifications; caching savings are marked incomplete rather than guaranteed.`,
      warnings: [
        `Incomplete scheduled caching specification for ${rates.displayName} as of ${rates.asOfDate}.`,
      ],
    };
  }

  const prefixFraction = repeatedPrefixPercentage / 100;
  const prefixTokensPerRequest = avgInputTokens * prefixFraction;
  const totalPrefixTokens = requestsPerMonth * prefixTokensPerRequest;
  const uncachedInputTokens = requestsPerMonth * avgInputTokens - totalPrefixTokens;

  const warnings: string[] = [];
  if (
    prefixTokensPerRequest > 0 &&
    prefixTokensPerRequest < MIN_RECOMMENDED_CACHEABLE_PREFIX_TOKENS
  ) {
    warnings.push(
      `Repeated prefix is ${Math.round(prefixTokensPerRequest).toLocaleString()} tokens/request, below the typical ${MIN_RECOMMENDED_CACHEABLE_PREFIX_TOKENS.toLocaleString()}-token minimum cacheable prefix threshold; realized cache hit rates may be lower or zero.`
    );
  }

  const uncachedInputUsd =
    (uncachedInputTokens / 1_000_000) * rates.standardInputPerMillion!;
  const outputUsd =
    ((requestsPerMonth * avgOutputTokens) / 1_000_000) *
    rates.standardOutputPerMillion!;

  const requiresWriteCharge =
    rates.cacheWritePerMillion !== null ||
    rates.cacheWriteExtendedPerMillion !== null;
  const requiresStorageCharge = rates.cacheStoragePerMillionPerHour !== null;
  const isExplicitOrFeeBearing =
    rates.cachingMode === "explicit" ||
    requiresWriteCharge ||
    requiresStorageCharge;

  const ttlTierUsed: "short" | "extended" | null = requiresWriteCharge
    ? (cacheAssumptions?.ttlTier ?? "short")
    : null;

  const missingAssumptions: string[] = [];

  let selectedWriteRate: number | null = null;
  if (requiresWriteCharge) {
    selectedWriteRate =
      ttlTierUsed === "extended"
        ? rates.cacheWriteExtendedPerMillion
        : rates.cacheWritePerMillion;

    if (selectedWriteRate === null) {
      missingAssumptions.push(
        ttlTierUsed === "extended"
          ? "extendedTtlWriteRateUnavailableForModelTier"
          : "shortTtlWriteRateUnavailableForModelTier"
      );
    }

    const writes = cacheAssumptions?.cacheWritesPerMonth;
    if (
      typeof writes !== "number" ||
      !Number.isFinite(writes) ||
      writes < 0
    ) {
      missingAssumptions.push("cacheWritesPerMonth");
    }
  } else if (rates.cachingMode === "explicit" && !requiresStorageCharge) {
    missingAssumptions.push("explicitCacheWriteRateUnavailableForContextTier");
  }

  if (requiresStorageCharge) {
    const storageHours = cacheAssumptions?.storageHoursPerMonth;
    if (
      typeof storageHours !== "number" ||
      !Number.isFinite(storageHours) ||
      storageHours < 0
    ) {
      missingAssumptions.push("storageHoursPerMonth");
    }
  }

  if (isExplicitOrFeeBearing && missingAssumptions.length > 0) {
    warnings.push(
      `Prompt caching for ${rates.displayName} requires explicit assumptions (${missingAssumptions.join(", ")}); uncertain caching savings are excluded from guaranteed savings.`
    );
    return {
      status: "incomplete_assumptions",
      isGuaranteed: false,
      ttlTierUsed,
      uncachedCostUsd,
      netCachedCostUsd: null,
      savingsUsd: 0,
      missingAssumptions,
      breakdown: null,
      explanation: `Missing required ${rates.cachingMode} caching assumptions (${missingAssumptions.join(", ")}) for ${rates.displayName}. Savings are not claimed without cache-write and storage parameters.`,
      warnings,
    };
  }

  let cacheWriteUsd = 0;
  let cachedReadUsd = 0;
  if (requiresWriteCharge && selectedWriteRate !== null) {
    const writes = cacheAssumptions!.cacheWritesPerMonth!;
    const writeTokens = Math.min(
      totalPrefixTokens,
      writes * prefixTokensPerRequest
    );
    const readTokens = Math.max(0, totalPrefixTokens - writeTokens);
    cacheWriteUsd = (writeTokens / 1_000_000) * selectedWriteRate;
    cachedReadUsd = (readTokens / 1_000_000) * rates.cachedInputPerMillion;
  } else {
    cachedReadUsd =
      (totalPrefixTokens / 1_000_000) * rates.cachedInputPerMillion;
  }

  const cacheStorageUsd = requiresStorageCharge
    ? (prefixTokensPerRequest / 1_000_000) *
      rates.cacheStoragePerMillionPerHour! *
      cacheAssumptions!.storageHoursPerMonth!
    : 0;

  const netCachedCostUsd =
    uncachedInputUsd +
    cachedReadUsd +
    cacheWriteUsd +
    cacheStorageUsd +
    outputUsd;

  const breakdown: CachingCostBreakdown = {
    uncachedInputUsd,
    cachedReadUsd,
    cacheWriteUsd,
    cacheStorageUsd,
    outputUsd,
  };

  const rawSavings = uncachedCostUsd - netCachedCostUsd;
  if (rawSavings <= 0) {
    return {
      status: "not_beneficial",
      isGuaranteed: true,
      ttlTierUsed,
      uncachedCostUsd,
      netCachedCostUsd,
      savingsUsd: 0,
      missingAssumptions: [],
      breakdown,
      explanation: `Prompt caching on ${rates.displayName} yields no net savings because write/storage overhead offsets the cached read discount.`,
      warnings,
    };
  }

  const modeLabel =
    rates.cachingMode === "explicit"
      ? `explicit (${ttlTierUsed ?? "storage"})`
      : "implicit";

  return {
    status: "applied",
    isGuaranteed: true,
    ttlTierUsed,
    uncachedCostUsd,
    netCachedCostUsd,
    savingsUsd: rawSavings,
    missingAssumptions: [],
    breakdown,
    explanation: `Applied ${modeLabel} prompt caching on ${repeatedPrefixPercentage}% of input tokens (${(totalPrefixTokens / 1_000_000).toFixed(3)}M prefix tokens) for ${rates.displayName}.`,
    warnings,
  };
}

export interface SelectionWithCostsResult {
  selectionResult: ModelSelectionResult;
  contextCompatibleCatalog: CatalogModel[];
  contextExcludedModelIds: string[];
  estimatedCostsByModelId: Record<string, number>;
  ratesByModelId: Map<string, EffectiveModelRates>;
}

/**
 * Resolves effective pricing for candidate models, filters out models whose
 * context window cannot fit the workload, builds deterministic **standard
 * uncached/unbatched** monthly cost estimates, and delegates candidate ranking
 * to `selectCandidateModelsForWorkload`.
 *
 * Explicit design note: candidate ranking uses standard uncached, unbatched
 * monthly costs (respecting `asOfDate` and long-context tiers) rather than
 * guessing unverified cache/batch utilization; those levers are applied after
 * quality-compliant model selection.
 */
export function selectCandidatesWithEstimatedCosts(
  workload: WorkloadConfig,
  options: CostCalculationOptions = {}
): SelectionWithCostsResult {
  const catalog = options.catalog ?? MODEL_CATALOG;
  const contextCompatibleCatalog: CatalogModel[] = [];
  const contextExcludedModelIds: string[] = [];
  const estimatedCostsByModelId: Record<string, number> = {};
  const ratesByModelId = new Map<string, EffectiveModelRates>();

  for (const model of catalog) {
    const rates = resolveEffectiveModelRates(model, {
      avgInputTokens: workload.avgInputTokens,
      avgOutputTokens: workload.avgOutputTokens,
      asOfDate: options.asOfDate,
      nodeEnv: options.nodeEnv,
    });
    ratesByModelId.set(model.id, rates);

    if (rates.exceedsContextWindow) {
      contextExcludedModelIds.push(model.id);
      continue;
    }

    contextCompatibleCatalog.push(model);

    const standardCost = calculateStandardSliceCostUsd(
      workload.requestsPerMonth,
      workload.avgInputTokens,
      workload.avgOutputTokens,
      rates
    );
    if (standardCost !== null) {
      estimatedCostsByModelId[model.id] = standardCost;
    }
  }

  const selectionResult = selectCandidateModelsForWorkload({
    taskType: workload.taskType,
    qualityRequirement: workload.qualityRequirement,
    catalog: contextCompatibleCatalog,
    baselineModelId: workload.model,
    allowPreview: options.allowPreviewModels,
    enterpriseAccess: options.enterpriseAccess,
    estimatedCostsByModelId,
  });

  return {
    selectionResult,
    contextCompatibleCatalog,
    contextExcludedModelIds,
    estimatedCostsByModelId,
    ratesByModelId,
  };
}
