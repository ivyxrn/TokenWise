import { z } from "zod";
import {
  workloadCollectionSchema,
  workloadEntrySchema,
} from "@/features/workload/schemas";
import { MODEL_CATALOG } from "@/lib/model-catalog";
import {
  ASSUMED_COMMITTED_CAPACITY_DISCOUNT_RATE,
  type PortfolioCostSummary,
} from "@/types/cost-engine";
import {
  COST_ENGINE_VERSION,
  MODEL_CATALOG_VERIFIED_DATE,
  REPORT_SCHEMA_VERSION,
  type PersistedCostReportV1,
  type SerializableCostCalculationOptions,
} from "@/types/report";
import type { WorkloadConfig } from "@/types/workload";

export const MAX_WORKLOADS_PER_REQUEST = 25;
export const MAX_CACHE_WRITES_PER_MONTH = 100_000_000_000;
export const MAX_STORAGE_HOURS_PER_MONTH = 1_000_000;
export const MAX_MONTHLY_REQUESTS_BOUND = 1_000_000_000_000;
export const MAX_TOKENS_PER_REQUEST_BOUND = 10_000_000;

const FORBIDDEN_RECORD_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function isValidIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export const isoDateStringSchema = z
  .string()
  .trim()
  .refine(isValidIsoCalendarDate, {
    message: "Pricing date must be a valid ISO YYYY-MM-DD calendar date.",
  });

export const sliceCacheAssumptionsSchema = z
  .object({
    ttlTier: z.enum(["short", "extended"]).optional(),
    cacheWritesPerMonth: z
      .number({ error: "Cache writes per month must be a finite number." })
      .finite("Cache writes per month must be finite.")
      .min(0, "Cache writes per month cannot be negative.")
      .max(
        MAX_CACHE_WRITES_PER_MONTH,
        "Cache writes per month exceeds supported bounds."
      )
      .optional(),
    storageHoursPerMonth: z
      .number({ error: "Storage hours per month must be a finite number." })
      .finite("Storage hours per month must be finite.")
      .min(0, "Storage hours per month cannot be negative.")
      .max(
        MAX_STORAGE_HOURS_PER_MONTH,
        "Storage hours per month exceeds supported bounds."
      )
      .optional(),
  })
  .strict();

export const explicitCacheAssumptionsSchema = sliceCacheAssumptionsSchema
  .extend({
    byModelId: z
      .record(
        z
          .string()
          .trim()
          .min(1, "Model override key cannot be empty.")
          .max(120, "Model override key is too long.")
          .refine((key) => !FORBIDDEN_RECORD_KEYS.has(key), {
            message: "Invalid model override key.",
          }),
        sliceCacheAssumptionsSchema
      )
      .refine((record) => Object.keys(record).length <= MAX_WORKLOADS_PER_REQUEST, {
        message: `At most ${MAX_WORKLOADS_PER_REQUEST} model cache overrides are allowed.`,
      })
      .optional(),
    byRoutingRole: z
      .object({
        primary: sliceCacheAssumptionsSchema.optional(),
        simpleRouted: sliceCacheAssumptionsSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const modelRoutingOptionsSchema = z
  .object({
    enabled: z.boolean().optional(),
    simpleTrafficPercentage: z
      .number({ error: "Simple traffic percentage must be a finite number." })
      .finite("Simple traffic percentage must be finite.")
      .min(0, "Simple traffic percentage must be between 0 and 100.")
      .max(100, "Simple traffic percentage must be between 0 and 100.")
      .optional(),
  })
  .strict();

export const committedCapacityOptionsSchema = z
  .object({
    enabled: z.boolean().optional(),
    discountRate: z
      .number({ error: "Committed capacity discount rate must be a finite number." })
      .finite("Committed capacity discount rate must be finite.")
      .min(0, "Committed capacity discount rate cannot be negative.")
      .max(
        ASSUMED_COMMITTED_CAPACITY_DISCOUNT_RATE,
        "Committed capacity discount rate cannot exceed the 20% assumed flat rate."
      )
      .optional(),
  })
  .strict();

const clientEnterpriseAccessSchema = z
  .object({
    enabled: z.boolean(),
    hasAccess: z.boolean().optional(),
    verifiedEntitlement: z
      .object({
        verificationSource: z.string().trim().max(64),
        accessibleModelIds: z.array(z.string().trim().max(120)).max(50),
      })
      .strict()
      .optional(),
  })
  .strict();

export const costCalculationOptionsSchema = z
  .object({
    asOfDate: isoDateStringSchema.optional(),
    allowPreviewModels: z.boolean().optional(),
    enterpriseAccess: clientEnterpriseAccessSchema.optional(),
    cacheAssumptions: explicitCacheAssumptionsSchema.optional(),
    routing: modelRoutingOptionsSchema.optional(),
    committedCapacity: committedCapacityOptionsSchema.optional(),
  })
  .strict();

export type ValidatedCostCalculationOptionsInput = z.infer<
  typeof costCalculationOptionsSchema
>;

export const boundedWorkloadConfigSchema = workloadEntrySchema.superRefine(
  (item, ctx) => {
    if (item.requestsPerMonth > MAX_MONTHLY_REQUESTS_BOUND) {
      ctx.addIssue({
        code: "custom",
        path: ["requestsPerMonth"],
        message: "Monthly request volume exceeds supported calculation bounds.",
      });
    }
    if (item.avgInputTokens > MAX_TOKENS_PER_REQUEST_BOUND) {
      ctx.addIssue({
        code: "custom",
        path: ["avgInputTokens"],
        message: "Average input tokens exceed supported calculation bounds.",
      });
    }
    if (item.avgOutputTokens > MAX_TOKENS_PER_REQUEST_BOUND) {
      ctx.addIssue({
        code: "custom",
        path: ["avgOutputTokens"],
        message: "Average output tokens exceed supported calculation bounds.",
      });
    }
  }
);

export const analyzeWorkloadRequestSchema = z
  .object({
    workloads: workloadCollectionSchema
      .max(
        MAX_WORKLOADS_PER_REQUEST,
        `Analyze at most ${MAX_WORKLOADS_PER_REQUEST} workloads per request.`
      )
      .pipe(z.array(boundedWorkloadConfigSchema).min(1).max(MAX_WORKLOADS_PER_REQUEST)),
    options: costCalculationOptionsSchema.optional(),
  })
  .strict();

export type AnalyzeWorkloadRequest = z.infer<
  typeof analyzeWorkloadRequestSchema
>;

/**
 * Helper to construct a versioned `PersistedCostReportV1` snapshot contract
 * (in-memory only in Milestone A; database storage will be added in Milestone D).
 */
export function buildPersistedCostReportV1(params: {
  id: string;
  createdAt?: string;
  workloads: readonly WorkloadConfig[];
  calculationOptions: SerializableCostCalculationOptions;
  summary: PortfolioCostSummary;
}): PersistedCostReportV1 {
  return {
    id: params.id,
    schemaVersion: REPORT_SCHEMA_VERSION,
    createdAt: params.createdAt ?? new Date().toISOString(),
    asOfDate: params.summary.asOfDate,
    catalogVerifiedDate: MODEL_CATALOG_VERIFIED_DATE,
    workloads: params.workloads,
    calculationOptions: params.calculationOptions,
    summary: params.summary,
    metadata: {
      catalogVerifiedDate: MODEL_CATALOG_VERIFIED_DATE,
      catalogModelCount: MODEL_CATALOG.length,
      asOfDate: params.summary.asOfDate,
      calculationEngineVersion: COST_ENGINE_VERSION,
      enterpriseAccessVerified: false,
    },
  };
}
