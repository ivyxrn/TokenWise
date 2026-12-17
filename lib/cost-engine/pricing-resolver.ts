import {
  NON_PRODUCTION_FALLBACK_AS_OF_DATE,
  type CostCalculationOptions,
  type EffectiveModelRates,
} from "@/types/cost-engine";
import type { CatalogModel } from "@/types/model-catalog";

export interface PricingResolutionContext {
  avgInputTokens: number;
  avgOutputTokens: number;
  asOfDate?: string;
  nodeEnv?: string;
}

function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === dateStr
  );
}

/**
 * Resolves the effective pricing date (`YYYY-MM-DD`) deterministically.
 * - Production requires an explicit valid `asOfDate`.
 * - Non-production/test contexts fall back to `NON_PRODUCTION_FALLBACK_AS_OF_DATE`
 *   with an explicit warning when omitted.
 */
export function resolveAsOfDate(
  options?: Pick<CostCalculationOptions, "asOfDate" | "nodeEnv">
): {
  asOfDate: string;
  usedFallback: boolean;
  warning: string | null;
} {
  const env = options?.nodeEnv ?? process.env.NODE_ENV;
  const rawDate = options?.asOfDate;

  if (!rawDate) {
    if (env === "production") {
      throw new Error(
        'Effective pricing date ("asOfDate") is required in production.'
      );
    }
    return {
      asOfDate: NON_PRODUCTION_FALLBACK_AS_OF_DATE,
      usedFallback: true,
      warning: `No explicit asOfDate provided; using non-production fallback date ${NON_PRODUCTION_FALLBACK_AS_OF_DATE}. Supply an explicit YYYY-MM-DD date in production.`,
    };
  }

  if (!isValidIsoDate(rawDate)) {
    if (env === "production") {
      throw new Error(
        `Invalid effective pricing date ("${rawDate}"); production callers must supply a valid YYYY-MM-DD date.`
      );
    }
    return {
      asOfDate: NON_PRODUCTION_FALLBACK_AS_OF_DATE,
      usedFallback: true,
      warning: `Invalid asOfDate "${rawDate}" provided; fell back to non-production date ${NON_PRODUCTION_FALLBACK_AS_OF_DATE}.`,
    };
  }

  return { asOfDate: rawDate, usedFallback: false, warning: null };
}

function isValidNonNegativeRate(
  value: number | null | undefined
): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Resolves effective per-million-token pricing rates for a catalog model
 * given a workload's token length and an effective date, using only structured
 * catalogue metadata (never parsing prose notes at runtime).
 *
 * Long-context thresholds are resolved BEFORE scheduled changes so an
 * incomplete scheduled transition can never be masked by long-context rates.
 */
export function resolveEffectiveModelRates(
  model: CatalogModel,
  context: PricingResolutionContext
): EffectiveModelRates {
  const { asOfDate, warning: dateWarning } = resolveAsOfDate({
    asOfDate: context.asOfDate,
    nodeEnv: context.nodeEnv,
  });
  const warnings: string[] = [];
  if (dateWarning) {
    warnings.push(dateWarning);
  }

  const threshold = model.pricing.longContextThresholdTokens;
  const isLongContextActive =
    threshold !== null && context.avgInputTokens > threshold;

  let inputPerMillion = isLongContextActive
    ? model.pricing.longContextInputPerMillion
    : model.pricing.inputPerMillion;
  let outputPerMillion = isLongContextActive
    ? model.pricing.longContextOutputPerMillion
    : model.pricing.outputPerMillion;
  let cachedInputPerMillion = isLongContextActive
    ? model.pricing.caching.longContextCachedInputPerMillion
    : model.pricing.caching.cachedInputPerMillion;
  let cacheWritePerMillion = isLongContextActive
    ? model.pricing.caching.longContextCacheWritePerMillion
    : model.pricing.caching.cacheWritePerMillion;
  let cacheWriteExtendedPerMillion = isLongContextActive
    ? model.pricing.caching.longContextCacheWriteExtendedPerMillion
    : model.pricing.caching.cacheWriteExtendedPerMillion;
  let cacheStoragePerMillionPerHour =
    model.pricing.caching.cacheStoragePerMillionPerHour;
  let batchInputPerMillion = isLongContextActive
    ? model.pricing.batch.longContextBatchInputPerMillion
    : model.pricing.batch.batchInputPerMillion;
  let batchOutputPerMillion = isLongContextActive
    ? model.pricing.batch.longContextBatchOutputPerMillion
    : model.pricing.batch.batchOutputPerMillion;
  let cachingMode = model.pricing.caching.mode;

  let scheduledChangeStatus: EffectiveModelRates["scheduledChangeStatus"] =
    "none";
  let standardScheduleIncomplete = false;
  let batchScheduleIncomplete = false;

  const scheduledChanges = [...(model.pricing.scheduledChanges ?? [])].sort(
    (a, b) => a.effectiveDate.localeCompare(b.effectiveDate, "en")
  );

  for (const change of scheduledChanges) {
    if (change.effectiveDate > asOfDate) {
      warnings.push(
        `Scheduled pricing notice (${change.effectiveDate}) for ${model.displayName}: ${change.description}`
      );
      continue;
    }

    const scopes = change.affectedScopes ?? ["standard", "caching", "batch"];

    if (!change.isComplete) {
      scheduledChangeStatus = "incomplete";
      warnings.push(
        `Scheduled pricing change effective ${change.effectiveDate} for ${model.displayName} cannot be completely resolved from verified specs: ${change.description}`
      );

      // Never silently fall back to expired rates on incomplete affected scopes.
      if (scopes.includes("standard")) {
        standardScheduleIncomplete = true;
        inputPerMillion = null;
        outputPerMillion = null;
      }
      if (scopes.includes("batch")) {
        batchScheduleIncomplete = true;
        batchInputPerMillion = null;
        batchOutputPerMillion = null;
      }
      if (scopes.includes("caching")) {
        if (change.cacheWritePerMillion !== undefined) {
          cacheWritePerMillion = change.cacheWritePerMillion;
          if (
            cachingMode === "implicit" &&
            change.cacheWritePerMillion !== null
          ) {
            cachingMode = "explicit";
          }
        }
      }
      continue;
    }

    scheduledChangeStatus = "applied";
    if (isLongContextActive) {
      if (change.longContextInputPerMillion !== undefined) {
        inputPerMillion = change.longContextInputPerMillion;
      }
      if (change.longContextOutputPerMillion !== undefined) {
        outputPerMillion = change.longContextOutputPerMillion;
      }
      if (change.longContextCachedInputPerMillion !== undefined) {
        cachedInputPerMillion = change.longContextCachedInputPerMillion;
      }
      if (change.longContextCacheWritePerMillion !== undefined) {
        cacheWritePerMillion = change.longContextCacheWritePerMillion;
      }
      if (change.longContextCacheWriteExtendedPerMillion !== undefined) {
        cacheWriteExtendedPerMillion =
          change.longContextCacheWriteExtendedPerMillion;
      }
      if (change.longContextBatchInputPerMillion !== undefined) {
        batchInputPerMillion = change.longContextBatchInputPerMillion;
      }
      if (change.longContextBatchOutputPerMillion !== undefined) {
        batchOutputPerMillion = change.longContextBatchOutputPerMillion;
      }
    } else {
      if (change.inputPerMillion !== undefined) {
        inputPerMillion = change.inputPerMillion;
      }
      if (change.outputPerMillion !== undefined) {
        outputPerMillion = change.outputPerMillion;
      }
      if (change.cachedInputPerMillion !== undefined) {
        cachedInputPerMillion = change.cachedInputPerMillion;
      }
      if (change.cacheWritePerMillion !== undefined) {
        cacheWritePerMillion = change.cacheWritePerMillion;
      }
      if (change.cacheWriteExtendedPerMillion !== undefined) {
        cacheWriteExtendedPerMillion = change.cacheWriteExtendedPerMillion;
      }
      if (change.batchInputPerMillion !== undefined) {
        batchInputPerMillion = change.batchInputPerMillion;
      }
      if (change.batchOutputPerMillion !== undefined) {
        batchOutputPerMillion = change.batchOutputPerMillion;
      }
    }

    if (change.cacheStoragePerMillionPerHour !== undefined) {
      cacheStoragePerMillionPerHour = change.cacheStoragePerMillionPerHour;
    }

    warnings.push(
      `Applied scheduled pricing effective ${change.effectiveDate} for ${model.displayName}: ${change.description}`
    );
  }

  const totalTokensPerRequest =
    context.avgInputTokens + context.avgOutputTokens;
  const exceedsContextWindow =
    model.contextWindowTokens !== null &&
    totalTokensPerRequest > model.contextWindowTokens;

  if (exceedsContextWindow && model.contextWindowTokens !== null) {
    warnings.push(
      `Workload requires ${totalTokensPerRequest.toLocaleString()} total tokens/request, exceeding ${model.displayName}'s ${model.contextWindowTokens.toLocaleString()} context window.`
    );
  }

  const isPricingAvailable =
    !standardScheduleIncomplete &&
    isValidNonNegativeRate(inputPerMillion) &&
    isValidNonNegativeRate(outputPerMillion);

  const batchSupported =
    !batchScheduleIncomplete &&
    model.pricing.batch.supported &&
    isValidNonNegativeRate(batchInputPerMillion) &&
    isValidNonNegativeRate(batchOutputPerMillion);

  let batchDiscountPercent = model.pricing.batch.discountPercent;
  if (
    batchSupported &&
    isPricingAvailable &&
    inputPerMillion! > 0 &&
    batchInputPerMillion !== null
  ) {
    if (
      batchInputPerMillion === inputPerMillion &&
      batchOutputPerMillion === outputPerMillion
    ) {
      batchDiscountPercent = 0;
    }
  }

  const stacksRaw = model.pricing.batch.stacksWithCaching;
  const batchStacksWithCaching = stacksRaw === true;
  const batchStackingWarning =
    batchSupported && model.pricing.caching.supported && stacksRaw === null
      ? `Provider stacking between batch discounts and prompt caching is not explicitly confirmed for ${model.displayName}; applied conservative non-stacking behaviour.`
      : null;

  return {
    modelId: model.id,
    displayName: model.displayName,
    availability: model.availability,
    asOfDate,
    isPricingAvailable,
    isLongContextActive,
    longContextThresholdTokens: threshold,
    exceedsContextWindow,
    contextWindowTokens: model.contextWindowTokens,
    standardInputPerMillion: inputPerMillion,
    standardOutputPerMillion: outputPerMillion,
    cachingSupported:
      model.pricing.caching.supported &&
      isValidNonNegativeRate(cachedInputPerMillion),
    cachingMode: model.pricing.caching.supported
      ? cachingMode
      : "unsupported",
    cachedInputPerMillion,
    cacheWritePerMillion,
    cacheWriteExtendedPerMillion,
    cacheStoragePerMillionPerHour,
    batchSupported,
    batchDiscountPercent,
    batchInputPerMillion,
    batchOutputPerMillion,
    batchStacksWithCaching,
    batchStackingWarning,
    committedCapacitySupported: model.pricing.committedCapacity.supported,
    scheduledChangeStatus,
    warnings,
  };
}
