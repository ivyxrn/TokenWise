import { MODEL_CATALOG } from "@/lib/model-catalog";
import type { CatalogModel, TaskSuitability } from "@/types/model-catalog";
import type { QualityRequirement, WorkloadCategory } from "@/types/workload";

export interface VerifiedEnterpriseEntitlement {
  /**
   * Marker indicating entitlements were resolved by a trusted server-side check
   * (e.g. a future Supabase Auth + organization entitlement resolver), never a
   * client-supplied flag.
   */
  readonly verificationSource: "server_verified";
  /** Explicit allowlist of enterprise-only model IDs verified for the account. */
  readonly accessibleModelIds: readonly string[];
}

export interface EnterpriseAccessPolicy {
  enabled: boolean;
  /**
   * Untrusted caller/client hint kept strictly inert: passing `hasAccess: true`
   * never grants access to enterprise-only models without `verifiedEntitlement`.
   */
  hasAccess?: boolean;
  /**
   * Trusted server-resolved enterprise entitlements. Fails closed when omitted.
   */
  verifiedEntitlement?: VerifiedEnterpriseEntitlement;
}

/**
 * Default server-side enterprise entitlement resolver.
 * TokenWise currently has no user authentication or organization billing store;
 * until Supabase Auth and server-side entitlement checks are implemented, this
 * fails closed by returning `undefined`.
 */
export function getUnconfiguredEnterpriseEntitlement():
  | VerifiedEnterpriseEntitlement
  | undefined {
  return undefined;
}

export interface ModelSelectionOptions {
  taskType: WorkloadCategory;
  qualityRequirement: QualityRequirement;
  catalog?: readonly CatalogModel[];
  /**
   * Optional baseline workload model ID (reference only). Baseline models are
   * kept strictly separate from recommended candidates and never trigger fallback
   * when `qualityRequirement === "must-stay-frontier"`.
   */
  baselineModelId?: string;
  allowPreview?: boolean;
  enterpriseAccess?: EnterpriseAccessPolicy;
  /**
   * Optional pre-computed cost estimates (in USD) keyed by model ID,
   * supplied by the future deterministic cost engine for cost ranking.
   * Missing, null, NaN, infinite, or negative entries are treated as unknown
   * cost and never coerced to zero.
   */
  estimatedCostsByModelId?: Readonly<
    Record<string, number | null | undefined>
  >;
}

export type CandidatePricingStatus =
  | "estimated"
  | "catalog_only"
  | "incomplete";

export type CandidateWarningCode = "preview_model";

export interface RankedModelCandidate {
  model: CatalogModel;
  suitability: Exclude<TaskSuitability, "limited">;
  preferenceRank: number;
  isPreview: boolean;
  warningCode: CandidateWarningCode | null;
  warning: string | null;
  availabilityNote: string | null;
  hasCompleteCatalogPricing: boolean;
  estimatedCostUsd: number | null;
  pricingStatus: CandidatePricingStatus;
}

export interface ModelSelectionResult {
  status: "ok" | "no_eligible_model";
  candidates: RankedModelCandidate[];
  /**
   * Suitable models excluded from primary `candidates` because pricing was
   * unknown or incomplete for `cheapest-that-works` cost evaluation.
   */
  unpricedSuitableCandidates: RankedModelCandidate[];
  baselineModelId: string | null;
  costOrderingApplied: boolean;
  hasPreviewCandidates: boolean;
  reason: string | null;
}

const PREVIEW_WARNING =
  "Preview model: subject to availability, rate-limit, and pricing changes.";

export function isModelAvailableForSelection(
  model: CatalogModel,
  options: Pick<ModelSelectionOptions, "allowPreview" | "enterpriseAccess"> = {}
): boolean {
  switch (model.availability) {
    case "available":
      return true;
    case "preview":
      return Boolean(options.allowPreview);
    case "deprecated":
    case "retired":
      return false;
    case "enterprise-only": {
      const enterprise = options.enterpriseAccess;
      if (!enterprise?.enabled) {
        return false;
      }
      const entitlement = enterprise.verifiedEntitlement;
      if (
        !entitlement ||
        entitlement.verificationSource !== "server_verified"
      ) {
        return false;
      }
      return entitlement.accessibleModelIds.includes(model.id);
    }
  }
}

export function isTaskSuitable(
  model: CatalogModel,
  taskType: WorkloadCategory
): boolean {
  const rating = model.taskSuitability[taskType];
  return rating === "optimal" || rating === "capable";
}

function getGoodEnoughPriority(
  model: CatalogModel,
  suitability: Exclude<TaskSuitability, "limited">
): number | null {
  if (model.tier === "mid-tier" && suitability === "optimal") return 1;
  if (model.tier === "mid-tier" && suitability === "capable") return 2;
  if (model.tier === "smallest" && suitability === "optimal") return 3;
  if (model.tier === "smallest" && suitability === "capable") return 4;
  return null;
}

export function hasCompleteStandardPricing(model: CatalogModel): boolean {
  const { inputPerMillion, outputPerMillion } = model.pricing;
  return (
    typeof inputPerMillion === "number" &&
    Number.isFinite(inputPerMillion) &&
    inputPerMillion >= 0 &&
    typeof outputPerMillion === "number" &&
    Number.isFinite(outputPerMillion) &&
    outputPerMillion >= 0
  );
}

function resolveEstimatedCostUsd(
  model: CatalogModel,
  hasCompletePricing: boolean,
  estimatedCostsByModelId?: Readonly<Record<string, number | null | undefined>>
): number | null {
  if (!hasCompletePricing || !estimatedCostsByModelId) {
    return null;
  }
  if (
    !Object.prototype.hasOwnProperty.call(estimatedCostsByModelId, model.id)
  ) {
    return null;
  }
  const rawCost = estimatedCostsByModelId[model.id];
  if (typeof rawCost === "number" && Number.isFinite(rawCost) && rawCost >= 0) {
    return rawCost;
  }
  return null;
}

function toRankedCandidate(
  model: CatalogModel,
  suitability: Exclude<TaskSuitability, "limited">,
  preferenceRank: number,
  estimatedCostsByModelId?: Readonly<Record<string, number | null | undefined>>
): RankedModelCandidate {
  const isPreview = model.availability === "preview";
  const hasCompletePricing = hasCompleteStandardPricing(model);
  const estimatedCostUsd = resolveEstimatedCostUsd(
    model,
    hasCompletePricing,
    estimatedCostsByModelId
  );
  const pricingStatus: CandidatePricingStatus = !hasCompletePricing
    ? "incomplete"
    : estimatedCostUsd !== null
      ? "estimated"
      : "catalog_only";

  return {
    model,
    suitability,
    preferenceRank,
    isPreview,
    warningCode: isPreview ? "preview_model" : null,
    warning: isPreview ? PREVIEW_WARNING : null,
    availabilityNote: model.availabilityNote,
    hasCompleteCatalogPricing: hasCompletePricing,
    estimatedCostUsd,
    pricingStatus,
  };
}

/**
 * Deterministic final tie-breaker across all selection strategies so candidate
 * ordering never depends on catalog insertion order.
 */
function compareModelIds(aId: string, bId: string): number {
  return aId.localeCompare(bId, "en");
}

function compareCandidateCost(
  a: RankedModelCandidate,
  b: RankedModelCandidate
): number {
  const hasA = a.estimatedCostUsd !== null;
  const hasB = b.estimatedCostUsd !== null;

  if (hasA && hasB) {
    return a.estimatedCostUsd! - b.estimatedCostUsd!;
  }
  if (hasA) return -1;
  if (hasB) return 1;

  if (a.hasCompleteCatalogPricing !== b.hasCompleteCatalogPricing) {
    return a.hasCompleteCatalogPricing ? -1 : 1;
  }

  return 0;
}

function sortByPreferenceThenCost(candidates: RankedModelCandidate[]): void {
  candidates.sort((a, b) => {
    if (a.preferenceRank !== b.preferenceRank) {
      return a.preferenceRank - b.preferenceRank;
    }
    const costDiff = compareCandidateCost(a, b);
    if (costDiff !== 0) {
      return costDiff;
    }
    return compareModelIds(a.model.id, b.model.id);
  });
}

function buildResult(options: {
  status: "ok" | "no_eligible_model";
  candidates: RankedModelCandidate[];
  unpricedSuitableCandidates?: RankedModelCandidate[];
  baselineModelId?: string;
  reason: string | null;
}): ModelSelectionResult {
  const unpricedSuitableCandidates = options.unpricedSuitableCandidates ?? [];
  return {
    status: options.status,
    candidates: options.candidates,
    unpricedSuitableCandidates,
    baselineModelId: options.baselineModelId ?? null,
    costOrderingApplied: options.candidates.some(
      (candidate) => candidate.estimatedCostUsd !== null
    ),
    hasPreviewCandidates: options.candidates.some(
      (candidate) => candidate.isPreview
    ),
    reason: options.reason,
  };
}

/**
 * Selects and ranks eligible models according to TokenWise availability
 * filtering and explicit quality-requirement policies.
 */
export function selectCandidateModelsForWorkload(
  options: ModelSelectionOptions
): ModelSelectionResult {
  const catalog = options.catalog ?? MODEL_CATALOG;
  const availableModels = catalog.filter((model) =>
    isModelAvailableForSelection(model, options)
  );

  if (options.qualityRequirement === "must-stay-frontier") {
    const frontierCandidates: RankedModelCandidate[] = [];

    for (const model of availableModels) {
      if (!model.frontierEligible) {
        continue;
      }
      const rating = model.taskSuitability[options.taskType];
      if (rating === "limited") {
        continue;
      }
      const rank = rating === "optimal" ? 1 : 2;
      frontierCandidates.push(
        toRankedCandidate(model, rating, rank, options.estimatedCostsByModelId)
      );
    }

    if (frontierCandidates.length === 0) {
      return buildResult({
        status: "no_eligible_model",
        candidates: [],
        baselineModelId: options.baselineModelId,
        reason:
          "No eligible frontier model is available for this task and access configuration.",
      });
    }

    sortByPreferenceThenCost(frontierCandidates);

    return buildResult({
      status: "ok",
      candidates: frontierCandidates,
      baselineModelId: options.baselineModelId,
      reason: null,
    });
  }

  if (options.qualityRequirement === "good-enough") {
    const goodEnoughCandidates: RankedModelCandidate[] = [];

    for (const model of availableModels) {
      const rating = model.taskSuitability[options.taskType];
      if (rating === "limited") {
        continue;
      }
      const priority = getGoodEnoughPriority(model, rating);
      if (priority === null) {
        continue;
      }
      goodEnoughCandidates.push(
        toRankedCandidate(
          model,
          rating,
          priority,
          options.estimatedCostsByModelId
        )
      );
    }

    if (goodEnoughCandidates.length === 0) {
      return buildResult({
        status: "no_eligible_model",
        candidates: [],
        baselineModelId: options.baselineModelId,
        reason:
          "No eligible mid-tier or smallest model meets task suitability requirements.",
      });
    }

    sortByPreferenceThenCost(goodEnoughCandidates);

    return buildResult({
      status: "ok",
      candidates: goodEnoughCandidates,
      baselineModelId: options.baselineModelId,
      reason: null,
    });
  }

  // "cheapest-that-works"
  const hasProvidedCostMap = Boolean(
    options.estimatedCostsByModelId &&
      Object.keys(options.estimatedCostsByModelId).length > 0
  );
  const cheapestCandidates: RankedModelCandidate[] = [];
  const unpricedSuitableCandidates: RankedModelCandidate[] = [];

  for (const model of availableModels) {
    const rating = model.taskSuitability[options.taskType];
    if (rating === "limited") {
      continue;
    }
    const rank = rating === "optimal" ? 1 : 2;
    const candidate = toRankedCandidate(
      model,
      rating,
      rank,
      options.estimatedCostsByModelId
    );

    // Never allow models with incomplete catalog pricing (or missing/null
    // cost estimates when a cost map was provided) to be presented as the
    // cheapest eligible option.
    const canRankForCheapest = hasProvidedCostMap
      ? candidate.pricingStatus === "estimated"
      : candidate.hasCompleteCatalogPricing;

    if (canRankForCheapest) {
      cheapestCandidates.push(candidate);
    } else {
      unpricedSuitableCandidates.push(candidate);
    }
  }

  sortByPreferenceThenCost(unpricedSuitableCandidates);

  if (cheapestCandidates.length === 0) {
    return buildResult({
      status: "no_eligible_model",
      candidates: [],
      unpricedSuitableCandidates,
      baselineModelId: options.baselineModelId,
      reason: hasProvidedCostMap
        ? "No eligible model has a valid cost estimate to evaluate as the cheapest option."
        : unpricedSuitableCandidates.length > 0
          ? "No eligible model has complete pricing data to evaluate as the cheapest option."
          : "No eligible model meets task suitability requirements for cost optimization.",
    });
  }

  cheapestCandidates.sort((a, b) => {
    const costDiff = compareCandidateCost(a, b);
    if (costDiff !== 0) {
      return costDiff;
    }
    if (a.preferenceRank !== b.preferenceRank) {
      return a.preferenceRank - b.preferenceRank;
    }
    return compareModelIds(a.model.id, b.model.id);
  });

  return buildResult({
    status: "ok",
    candidates: cheapestCandidates,
    unpricedSuitableCandidates,
    baselineModelId: options.baselineModelId,
    reason: null,
  });
}
