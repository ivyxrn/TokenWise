import type { ProviderId } from "@/lib/providers";
import type { WorkloadCategory } from "@/types/workload";

export type ModelTier = "flagship" | "mid-tier" | "smallest";

export type ModelAvailability =
  | "available"
  | "preview"
  | "deprecated"
  | "enterprise-only"
  | "retired";

export type TaskSuitability = "optimal" | "capable" | "limited";

export interface ScheduledPriceChange {
  /** ISO date (YYYY-MM-DD) when the scheduled change takes effect (inclusive). */
  effectiveDate: string;
  description: string;
  /** False when official docs announce a change without complete rate/TTL details. */
  isComplete: boolean;
  /** Scopes affected by this scheduled transition; defaults to all scopes when omitted. */
  affectedScopes?: readonly ("standard" | "caching" | "batch")[];
  inputPerMillion?: number | null;
  outputPerMillion?: number | null;
  longContextInputPerMillion?: number | null;
  longContextOutputPerMillion?: number | null;
  cachedInputPerMillion?: number | null;
  cacheWritePerMillion?: number | null;
  cacheWriteExtendedPerMillion?: number | null;
  cacheStoragePerMillionPerHour?: number | null;
  longContextCachedInputPerMillion?: number | null;
  longContextCacheWritePerMillion?: number | null;
  longContextCacheWriteExtendedPerMillion?: number | null;
  batchInputPerMillion?: number | null;
  batchOutputPerMillion?: number | null;
  longContextBatchInputPerMillion?: number | null;
  longContextBatchOutputPerMillion?: number | null;
}

export interface PromptCachingPricing {
  supported: boolean;
  mode: "implicit" | "explicit" | "unsupported";
  /** Cost per 1M cached input tokens (read/hit) in USD, or null if unsupported/unlisted. */
  cachedInputPerMillion: number | null;
  /** Cost per 1M tokens for short-TTL cache writes in USD, or null if no write surcharge or unsupported. */
  cacheWritePerMillion: number | null;
  /** Cost per 1M tokens for extended-TTL cache writes in USD, or null if not applicable. */
  cacheWriteExtendedPerMillion: number | null;
  /** Hourly storage cost per 1M cached tokens in USD (e.g. Gemini explicit caching), or null. */
  cacheStoragePerMillionPerHour: number | null;
  /** Long-context (> longContextThresholdTokens) cached read rate in USD per 1M tokens, or null. */
  longContextCachedInputPerMillion: number | null;
  /** Long-context short-TTL cache write rate in USD per 1M tokens, or null. */
  longContextCacheWritePerMillion: number | null;
  /** Long-context extended-TTL cache write rate in USD per 1M tokens, or null. */
  longContextCacheWriteExtendedPerMillion: number | null;
  notes: string | null;
}

export interface BatchPricing {
  supported: boolean;
  /** Percentage discount compared to standard rates (e.g. 50 = 50% off, 0 = standard rate), or null if unsupported. */
  discountPercent: number | null;
  batchInputPerMillion: number | null;
  batchOutputPerMillion: number | null;
  /** Long-context (> longContextThresholdTokens) batch input rate in USD per 1M tokens, or null. */
  longContextBatchInputPerMillion: number | null;
  /** Long-context (> longContextThresholdTokens) batch output rate in USD per 1M tokens, or null. */
  longContextBatchOutputPerMillion: number | null;
  /**
   * Whether batch discounts explicitly stack with prompt caching (`true`), are mutually
   * exclusive / unsupported together (`false`), or unconfirmed in docs (`null`, treated conservatively as non-stacking).
   */
  stacksWithCaching: boolean | null;
  notes: string | null;
}

export interface CommittedCapacitySupport {
  supported: boolean;
  notes: string | null;
}

export interface ModelPricing {
  currency: "USD";
  unit: "per_million_tokens";
  /** Standard input token price in USD per 1M tokens, or null if unavailable/contact-sales. */
  inputPerMillion: number | null;
  /** Standard output token price in USD per 1M tokens, or null if unavailable/contact-sales. */
  outputPerMillion: number | null;
  /** Context length threshold above which long-context pricing applies, or null if flat pricing. */
  longContextThresholdTokens: number | null;
  longContextInputPerMillion: number | null;
  longContextOutputPerMillion: number | null;
  caching: PromptCachingPricing;
  batch: BatchPricing;
  committedCapacity: CommittedCapacitySupport;
  scheduledChanges?: readonly ScheduledPriceChange[];
  notes: string | null;
}

export interface CatalogModel {
  id: string;
  displayName: string;
  providerId: ProviderId;
  providerName: string;
  tier: ModelTier;
  /**
   * Explicit designation of whether this model qualifies for "Must stay frontier".
   * Never inferred from tier, name, or family (previous-gen flagships stay false).
   */
  frontierEligible: boolean;
  family: string;
  availability: ModelAvailability;
  availabilityNote: string | null;
  contextWindowTokens: number | null;
  supportedTaskTypes: readonly WorkloadCategory[];
  taskSuitability: Record<WorkloadCategory, TaskSuitability>;
  pricing: ModelPricing;
  officialPricingSourceUrl: string;
  lastVerifiedDate: string;
}
