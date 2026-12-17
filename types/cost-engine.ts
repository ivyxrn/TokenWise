import type { CatalogModel, ModelAvailability } from "@/types/model-catalog";
import type {
  EnterpriseAccessPolicy,
  ModelSelectionResult,
} from "@/lib/model-selection";
import type { WorkloadConfig } from "@/types/workload";

/**
 * Documented fallback effective date used strictly in non-production / test
 * contexts when `asOfDate` is omitted. Production callers must supply an
 * explicit `YYYY-MM-DD` effective date.
 */
export const NON_PRODUCTION_FALLBACK_AS_OF_DATE = "2026-12-17";
export const DEFAULT_ROUTING_SIMPLE_PERCENTAGE = 20;
export const ASSUMED_COMMITTED_CAPACITY_DISCOUNT_RATE = 0.2;

export interface SliceCacheAssumptions {
  /**
   * Cache retention TTL tier for providers with explicit write fees
   * (short: 5m Anthropic / 30m OpenAI; extended: 1h Anthropic / 12h OpenAI).
   */
  ttlTier?: "short" | "extended";
  /**
   * Explicit number of cache writes / prefix refreshes per month.
   * Required when the active model charges a cache write fee (`cacheWritePerMillion !== null`).
   */
  cacheWritesPerMonth?: number;
  /**
   * Monthly hours cached prefix tokens remain in provider storage.
   * Required when the active model charges hourly storage (`cacheStoragePerMillionPerHour !== null`).
   */
  storageHoursPerMonth?: number;
}

export interface ExplicitCacheAssumptions extends SliceCacheAssumptions {
  /** Optional model-specific cache assumptions keyed by catalog model ID. */
  byModelId?: Readonly<Record<string, SliceCacheAssumptions>>;
  /** Optional routing-role cache assumptions (`primary` vs `simpleRouted`). */
  byRoutingRole?: {
    primary?: SliceCacheAssumptions;
    simpleRouted?: SliceCacheAssumptions;
  };
}

export interface ModelRoutingOptions {
  /** Default `true`. Set `false` to disable intra-workload routing splits. */
  enabled?: boolean;
  /**
   * Percentage (0-100) of requests assumed simple enough for a cheaper secondary model.
   * Defaults to 20% (leaving 80% on the primary model) and is explicitly disclosed as assumed.
   */
  simpleTrafficPercentage?: number;
}

export interface CommittedCapacityOptions {
  /** Defaults to `false`. */
  enabled?: boolean;
  /** Assumed flat discount rate (default `0.20` = 20%). */
  discountRate?: number;
}

export interface CostCalculationOptions {
  /**
   * ISO YYYY-MM-DD pricing effective date.
   * Required in production; in non-production/test contexts, omitting it
   * falls back to `NON_PRODUCTION_FALLBACK_AS_OF_DATE` with a warning.
   */
  asOfDate?: string;
  /** Optional environment override for deterministic testing (`NODE_ENV` by default). */
  nodeEnv?: string;
  catalog?: readonly CatalogModel[];
  allowPreviewModels?: boolean;
  enterpriseAccess?: EnterpriseAccessPolicy;
  cacheAssumptions?: ExplicitCacheAssumptions;
  routing?: ModelRoutingOptions;
  committedCapacity?: CommittedCapacityOptions;
}

export interface EffectiveModelRates {
  modelId: string;
  displayName: string;
  availability: ModelAvailability;
  asOfDate: string;
  isPricingAvailable: boolean;
  isLongContextActive: boolean;
  longContextThresholdTokens: number | null;
  exceedsContextWindow: boolean;
  contextWindowTokens: number | null;
  standardInputPerMillion: number | null;
  standardOutputPerMillion: number | null;
  cachingSupported: boolean;
  cachingMode: "implicit" | "explicit" | "unsupported";
  cachedInputPerMillion: number | null;
  cacheWritePerMillion: number | null;
  cacheWriteExtendedPerMillion: number | null;
  cacheStoragePerMillionPerHour: number | null;
  batchSupported: boolean;
  batchDiscountPercent: number | null;
  batchInputPerMillion: number | null;
  batchOutputPerMillion: number | null;
  batchStacksWithCaching: boolean;
  batchStackingWarning: string | null;
  committedCapacitySupported: boolean;
  scheduledChangeStatus: "none" | "applied" | "incomplete";
  warnings: string[];
}

export interface CalculationLineItem {
  label: string;
  formula: string;
  /** Monetary USD amount, or `null` when pricing or optimization is unavailable (never coerced to `$0`). */
  amountUsd: number | null;
  note?: string;
}

export type CachingScenarioStatus =
  | "applied"
  | "not_applicable"
  | "unsupported"
  | "incomplete_assumptions"
  | "not_beneficial"
  | "pricing_unavailable";

export interface CachingCostBreakdown {
  uncachedInputUsd: number;
  cachedReadUsd: number;
  cacheWriteUsd: number;
  cacheStorageUsd: number;
  outputUsd: number;
}

export interface CachingCostResult {
  status: CachingScenarioStatus;
  isGuaranteed: boolean;
  ttlTierUsed: "short" | "extended" | null;
  uncachedCostUsd: number | null;
  netCachedCostUsd: number | null;
  savingsUsd: number;
  missingAssumptions: string[];
  breakdown: CachingCostBreakdown | null;
  explanation: string;
  warnings: string[];
}

export type BatchScenarioStatus =
  | "applied"
  | "not_applicable"
  | "unsupported"
  | "zero_discount"
  | "pricing_unavailable";

export interface BatchCostResult {
  status: BatchScenarioStatus;
  discountPercent: number | null;
  stacksWithCaching: boolean;
  savingsUsd: number;
  realTimeRequests: number;
  batchRequests: number;
  explanation: string;
  warnings: string[];
}

export interface RoutingSplitDisclosure {
  simplePercentage: number;
  complexPercentage: number;
  isDefaultAssumedSplit: boolean;
  disclosure: string;
}

export interface ModelRoutingResult {
  status:
    | "applied"
    | "disabled"
    | "not_applicable"
    | "already_cheapest"
    | "no_eligible_secondary"
    | "pricing_unavailable";
  complexModelId: string | null;
  simpleModelId: string | null;
  split: RoutingSplitDisclosure;
  savingsUsd: number;
  explanation: string;
  warnings: string[];
}

export interface CommittedCapacityResult {
  status: "applied" | "disabled" | "unsupported" | "pricing_unavailable";
  isAssumedDiscount: true;
  discountRate: number;
  eligibleSpendUsd: number | null;
  savingsUsd: number;
  explanation: string;
}

export interface ModelDowngradeResult {
  status:
    | "applied"
    | "compliance_upgrade"
    | "already_optimal"
    | "no_eligible_model"
    | "pricing_unavailable";
  baselineModelId: string;
  recommendedModelId: string | null;
  recommendedModelDisplayName: string | null;
  isPreviewRecommendation: boolean;
  previewWarning: string | null;
  savingsUsd: number;
  explanation: string;
}

export interface StandaloneLeversSummary {
  /** Standalone levers are evaluated independently against baseline and are NOT additive. */
  isAdditive: false;
  downgrade: ModelDowngradeResult;
  routing: ModelRoutingResult;
  caching: CachingCostResult;
  batch: BatchCostResult;
  committedCapacity: CommittedCapacityResult;
}

export interface CombinedOptimizationPipeline {
  /** Overall pipeline status; `no_eligible_model` when no valid candidate fits (e.g. context overflow or no frontier model). */
  status: "ok" | "no_eligible_model" | "pricing_unavailable";
  /** Sequential pipeline levers apply to disjoint slices/residual spend and sum to totalMonthlySavingsUsd. */
  isAdditive: true;
  downgrade: ModelDowngradeResult;
  routing: ModelRoutingResult;
  caching: CachingCostResult;
  batch: BatchCostResult;
  committedCapacity: CommittedCapacityResult;
  optimizedMonthlyCostUsd: number | null;
  totalMonthlySavingsUsd: number | null;
  totalSavingsPercentage: number | null;
}

export interface WorkloadCostAnalysis {
  workload: WorkloadConfig;
  asOfDate: string;
  baselineStatus: "ok" | "pricing_unavailable";
  baselineMonthlyCostUsd: number | null;
  baselineRates: EffectiveModelRates | null;
  selectionResult: ModelSelectionResult;
  standaloneLevers: StandaloneLeversSummary;
  combinedPipeline: CombinedOptimizationPipeline;
  explanations: CalculationLineItem[];
  warnings: string[];
}

export interface PipelineLeverTotals {
  downgrade: number;
  routing: number;
  caching: number;
  batch: number;
  committedCapacity: number;
}

export interface PortfolioCostSummary {
  asOfDate: string;
  workloads: WorkloadCostAnalysis[];
  pricedWorkloadCount: number;
  unpricedWorkloadCount: number;
  totalBaselineMonthlyCostUsd: number | null;
  totalOptimizedMonthlyCostUsd: number | null;
  totalMonthlySavingsUsd: number | null;
  totalSavingsPercentage: number | null;
  pipelineLeverTotalsUsd: PipelineLeverTotals;
  warnings: string[];
}
