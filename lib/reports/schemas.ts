import { z } from "zod";
import {
  qualityRequirementSchema,
  workloadTaskCategorySchema,
} from "@/features/workload/schemas";
import {
  MAX_MONTHLY_REQUESTS_BOUND,
  MAX_TOKENS_PER_REQUEST_BOUND,
  MAX_WORKLOADS_PER_REQUEST,
  boundedWorkloadConfigSchema,
  costCalculationOptionsSchema,
  isoDateStringSchema,
} from "@/lib/cost-engine/schemas";
import {
  REPORT_SCHEMA_VERSION,
  type PersistedCostReportV1,
} from "@/types/report";

export const reportIdSchema = z.string().uuid("Invalid report identifier.");

/**
 * Request body schema for `POST /api/reports`.
 * Validates `workloads` and `options` strictly while stripping any extra client-supplied
 * monetary fields (`summary`, `totalMonthlySavingsUsd`, etc.) so the server always
 * recomputes authoritative costs rather than trusting client totals.
 */
export const createReportRequestSchema = z.object({
  workloads: z
    .array(boundedWorkloadConfigSchema)
    .min(1, "Add at least one workload before creating a report.")
    .max(
      MAX_WORKLOADS_PER_REQUEST,
      `Persist at most ${MAX_WORKLOADS_PER_REQUEST} workloads per report.`
    ),
  options: costCalculationOptionsSchema.optional(),
});

export type CreateReportRequest = z.infer<typeof createReportRequestSchema>;

export const manageReportShareRequestSchema = z
  .object({
    action: z.enum(["revoke", "rotate"]),
    managementToken: z
      .string()
      .trim()
      .min(32, "Management token is required.")
      .max(256, "Invalid management token."),
  })
  .strict();

export type ManageReportShareRequest = z.infer<
  typeof manageReportShareRequestSchema
>;

export const createReportResponseSchema = z.object({
  reportId: reportIdSchema,
  createdAt: z.string().datetime({ offset: true }),
  asOfDate: isoDateStringSchema,
  catalogVerifiedDate: isoDateStringSchema,
  shareUrl: z.string().min(1),
  sharePath: z.string().min(1),
  managementToken: z.string().min(32),
});

export type CreateReportResponse = z.infer<typeof createReportResponseSchema>;

export const manageReportShareResponseSchema = z.object({
  reportId: reportIdSchema,
  action: z.enum(["revoke", "rotate"]),
  revokedAt: z.string().datetime({ offset: true }).nullable(),
  rotatedAt: z.string().datetime({ offset: true }).nullable(),
  shareUrl: z.string().min(1).nullable(),
  sharePath: z.string().min(1).nullable(),
});

export type ManageReportShareResponse = z.infer<
  typeof manageReportShareResponseSchema
>;

const finiteNumber = z.number().finite();
const nullableFiniteNumber = finiteNumber.nullable();

/**
 * Validates historical workloads stored inside a persisted snapshot without
 * coupling to the live `MODEL_CATALOG` so catalog updates cannot break old reports.
 */
const persistedWorkloadConfigSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1).max(120),
    provider: z.string().trim().min(1),
    model: z.string().trim().min(1),
    requestsPerMonth: z
      .number()
      .int()
      .positive()
      .max(MAX_MONTHLY_REQUESTS_BOUND),
    avgInputTokens: z
      .number()
      .int()
      .min(0)
      .max(MAX_TOKENS_PER_REQUEST_BOUND),
    avgOutputTokens: z
      .number()
      .int()
      .min(0)
      .max(MAX_TOKENS_PER_REQUEST_BOUND),
    taskType: workloadTaskCategorySchema,
    qualityRequirement: qualityRequirementSchema,
    repeatedPrefixPercentage: finiteNumber.min(0).max(100),
    batchableRequestsPercentage: finiteNumber.min(0).max(100),
  })
  .passthrough();

const persistedCandidateModelSchema = z
  .object({
    model: z
      .object({
        id: z.string().min(1),
        displayName: z.string().min(1),
        providerId: z.string().min(1),
        providerName: z.string().min(1),
        tier: z.enum(["flagship", "mid-tier", "smallest"]),
        availability: z.enum([
          "available",
          "preview",
          "deprecated",
          "retired",
          "enterprise-only",
        ]),
      })
      .passthrough(),
    suitability: z.enum(["optimal", "capable", "limited"]),
    preferenceRank: finiteNumber,
    isPreview: z.boolean(),
    warningCode: z.enum(["preview_model"]).nullable(),
    warning: z.string().nullable(),
    availabilityNote: z.string().nullable(),
    hasCompleteCatalogPricing: z.boolean(),
    estimatedCostUsd: nullableFiniteNumber,
    pricingStatus: z.enum(["estimated", "catalog_only", "incomplete"]),
  })
  .passthrough();

const persistedDowngradeResultSchema = z
  .object({
    status: z.enum([
      "applied",
      "compliance_upgrade",
      "already_optimal",
      "no_eligible_model",
      "pricing_unavailable",
    ]),
    baselineModelId: z.string().min(1),
    recommendedModelId: z.string().nullable(),
    recommendedModelDisplayName: z.string().nullable(),
    isPreviewRecommendation: z.boolean(),
    previewWarning: z.string().nullable(),
    savingsUsd: finiteNumber,
    explanation: z.string(),
  })
  .passthrough();

const persistedRoutingResultSchema = z
  .object({
    status: z.enum([
      "applied",
      "disabled",
      "not_applicable",
      "already_cheapest",
      "no_eligible_secondary",
      "pricing_unavailable",
    ]),
    complexModelId: z.string().nullable(),
    simpleModelId: z.string().nullable(),
    split: z.object({
      simplePercentage: finiteNumber.min(0).max(100),
      complexPercentage: finiteNumber.min(0).max(100),
      isDefaultAssumedSplit: z.boolean(),
      disclosure: z.string(),
    }),
    savingsUsd: finiteNumber,
    explanation: z.string(),
    warnings: z.array(z.string()),
  })
  .passthrough();

const persistedCachingResultSchema = z
  .object({
    status: z.enum([
      "applied",
      "not_applicable",
      "unsupported",
      "incomplete_assumptions",
      "not_beneficial",
      "pricing_unavailable",
    ]),
    isGuaranteed: z.boolean(),
    ttlTierUsed: z.enum(["short", "extended"]).nullable(),
    uncachedCostUsd: nullableFiniteNumber,
    netCachedCostUsd: nullableFiniteNumber,
    savingsUsd: finiteNumber,
    missingAssumptions: z.array(z.string()),
    breakdown: z
      .object({
        uncachedInputUsd: finiteNumber,
        cachedReadUsd: finiteNumber,
        cacheWriteUsd: finiteNumber,
        cacheStorageUsd: finiteNumber,
        outputUsd: finiteNumber,
      })
      .nullable(),
    explanation: z.string(),
    warnings: z.array(z.string()),
  })
  .passthrough();

const persistedBatchResultSchema = z
  .object({
    status: z.enum([
      "applied",
      "not_applicable",
      "unsupported",
      "zero_discount",
      "pricing_unavailable",
    ]),
    discountPercent: nullableFiniteNumber,
    stacksWithCaching: z.boolean(),
    savingsUsd: finiteNumber,
    realTimeRequests: finiteNumber.min(0),
    batchRequests: finiteNumber.min(0),
    explanation: z.string(),
    warnings: z.array(z.string()),
  })
  .passthrough();

const persistedCommittedResultSchema = z
  .object({
    status: z.enum(["applied", "disabled", "unsupported", "pricing_unavailable"]),
    isAssumedDiscount: z.literal(true),
    discountRate: finiteNumber.min(0).max(1),
    eligibleSpendUsd: nullableFiniteNumber,
    savingsUsd: finiteNumber,
    explanation: z.string(),
  })
  .passthrough();

const persistedWorkloadAnalysisSchema = z
  .object({
    workload: persistedWorkloadConfigSchema,
    asOfDate: isoDateStringSchema,
    baselineStatus: z.enum(["ok", "pricing_unavailable"]),
    baselineMonthlyCostUsd: nullableFiniteNumber,
    baselineRates: z.unknown().nullable(),
    selectionResult: z.object({
      status: z.enum(["ok", "no_eligible_model"]),
      candidates: z.array(persistedCandidateModelSchema),
      unpricedSuitableCandidates: z.array(persistedCandidateModelSchema),
      baselineModelId: z.string().nullable(),
      costOrderingApplied: z.boolean(),
      hasPreviewCandidates: z.boolean(),
      reason: z.string().nullable(),
    }),
    standaloneLevers: z.object({
      isAdditive: z.literal(false),
      downgrade: persistedDowngradeResultSchema,
      routing: persistedRoutingResultSchema,
      caching: persistedCachingResultSchema,
      batch: persistedBatchResultSchema,
      committedCapacity: persistedCommittedResultSchema,
    }),
    combinedPipeline: z.object({
      status: z.enum(["ok", "no_eligible_model", "pricing_unavailable"]),
      isAdditive: z.literal(true),
      downgrade: persistedDowngradeResultSchema,
      routing: persistedRoutingResultSchema,
      caching: persistedCachingResultSchema,
      batch: persistedBatchResultSchema,
      committedCapacity: persistedCommittedResultSchema,
      optimizedMonthlyCostUsd: nullableFiniteNumber,
      totalMonthlySavingsUsd: nullableFiniteNumber,
      totalSavingsPercentage: nullableFiniteNumber,
    }),
    explanations: z.array(
      z.object({
        label: z.string(),
        formula: z.string(),
        amountUsd: nullableFiniteNumber,
        note: z.string().optional(),
      })
    ),
    warnings: z.array(z.string()),
  })
  .passthrough();

export const persistedPortfolioCostSummarySchema = z.object({
  asOfDate: isoDateStringSchema,
  workloads: z.array(persistedWorkloadAnalysisSchema).min(1),
  pricedWorkloadCount: z.number().int().min(0),
  unpricedWorkloadCount: z.number().int().min(0),
  totalBaselineMonthlyCostUsd: nullableFiniteNumber,
  totalOptimizedMonthlyCostUsd: nullableFiniteNumber,
  totalMonthlySavingsUsd: nullableFiniteNumber,
  totalSavingsPercentage: nullableFiniteNumber,
  pipelineLeverTotalsUsd: z.object({
    downgrade: finiteNumber,
    routing: finiteNumber,
    caching: finiteNumber,
    batch: finiteNumber,
    committedCapacity: finiteNumber,
  }),
  warnings: z.array(z.string()),
});

export const persistedCostReportV1Schema: z.ZodType<PersistedCostReportV1> = z.object({
  id: reportIdSchema,
  schemaVersion: z.literal(REPORT_SCHEMA_VERSION),
  createdAt: z.string().datetime({ offset: true }),
  asOfDate: isoDateStringSchema,
  catalogVerifiedDate: isoDateStringSchema,
  workloads: z.array(persistedWorkloadConfigSchema).min(1),
  calculationOptions: costCalculationOptionsSchema.passthrough(),
  summary: persistedPortfolioCostSummarySchema,
  metadata: z.object({
    catalogVerifiedDate: isoDateStringSchema,
    catalogModelCount: z.number().int().min(1),
    asOfDate: isoDateStringSchema,
    calculationEngineVersion: z.string().min(1),
    enterpriseAccessVerified: z.boolean(),
  }),
}) as unknown as z.ZodType<PersistedCostReportV1>;
