import { z } from "zod";
import {
  costCalculationOptionsSchema,
  type ValidatedCostCalculationOptionsInput,
} from "@/lib/cost-engine/schemas";
import {
  createReportResponseSchema,
  manageReportShareResponseSchema,
  type CreateReportResponse,
  type ManageReportShareResponse,
} from "@/lib/reports/schemas";
import { DEFAULT_ROUTING_SIMPLE_PERCENTAGE } from "@/types/cost-engine";
import {
  COST_ENGINE_VERSION,
  REPORT_SCHEMA_VERSION,
  type AnalyzeWorkloadResponse,
} from "@/types/report";
import type { WorkloadConfig } from "@/types/workload";

export interface CalculationOptionsDraft {
  routingEnabled: boolean;
  simpleTrafficPercentage: string;
  ttlTier: "short" | "extended";
  cacheWritesPerMonth: string;
  storageHoursPerMonth: string;
  committedCapacityEnabled: boolean;
  allowPreviewModels: boolean;
}

export type CalculationOptionsFieldKey =
  | "simpleTrafficPercentage"
  | "cacheWritesPerMonth"
  | "storageHoursPerMonth";

export type CalculationOptionsFieldErrors = Partial<
  Record<CalculationOptionsFieldKey, string>
>;

export const DEFAULT_CALCULATION_OPTIONS_DRAFT: CalculationOptionsDraft = {
  routingEnabled: true,
  simpleTrafficPercentage: String(DEFAULT_ROUTING_SIMPLE_PERCENTAGE),
  ttlTier: "short",
  cacheWritesPerMonth: "",
  storageHoursPerMonth: "",
  committedCapacityEnabled: false,
  allowPreviewModels: false,
};

function parseOptionalNonNegativeNumber(raw: string): number | undefined | typeof Number.NaN {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  const parsed = Number(trimmed);
  return parsed;
}

export interface ParsedCalculationOptionsResult {
  valid: boolean;
  options?: ValidatedCostCalculationOptionsInput;
  errors: CalculationOptionsFieldErrors;
}

/**
 * Validates user-entered calculation option strings against the strict Zod
 * `costCalculationOptionsSchema` before calling `POST /api/workload/analyze`.
 */
export function parseCalculationOptionsDraft(
  draft: CalculationOptionsDraft
): ParsedCalculationOptionsResult {
  const errors: CalculationOptionsFieldErrors = {};

  const parsedRoutingPct = draft.routingEnabled
    ? Number(draft.simpleTrafficPercentage.trim() || "NaN")
    : undefined;
  const parsedWrites = parseOptionalNonNegativeNumber(draft.cacheWritesPerMonth);
  const parsedStorageHours = parseOptionalNonNegativeNumber(
    draft.storageHoursPerMonth
  );

  if (draft.routingEnabled && Number.isNaN(parsedRoutingPct)) {
    errors.simpleTrafficPercentage =
      "Enter a valid percentage between 0 and 100.";
  }

  if (Number.isNaN(parsedWrites)) {
    errors.cacheWritesPerMonth = "Enter a valid non-negative number or leave blank.";
  }

  if (Number.isNaN(parsedStorageHours)) {
    errors.storageHoursPerMonth =
      "Enter a valid non-negative number or leave blank.";
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  const hasAnyCacheInputs =
    parsedWrites !== undefined || parsedStorageHours !== undefined;

  const candidate: ValidatedCostCalculationOptionsInput = {
    allowPreviewModels: draft.allowPreviewModels,
    routing: draft.routingEnabled
      ? {
          enabled: true,
          simpleTrafficPercentage: parsedRoutingPct,
        }
      : { enabled: false },
    committedCapacity: {
      enabled: draft.committedCapacityEnabled,
    },
    ...(hasAnyCacheInputs
      ? {
          cacheAssumptions: {
            ttlTier: draft.ttlTier,
            ...(parsedWrites !== undefined
              ? { cacheWritesPerMonth: parsedWrites }
              : {}),
            ...(parsedStorageHours !== undefined
              ? { storageHoursPerMonth: parsedStorageHours }
              : {}),
          },
        }
      : {}),
  };

  const result = costCalculationOptionsSchema.safeParse(candidate);
  if (result.success) {
    return {
      valid: true,
      options: result.data,
      errors: {},
    };
  }

  for (const issue of result.error.issues) {
    const joined = issue.path.join(".");
    if (joined.includes("simpleTrafficPercentage")) {
      errors.simpleTrafficPercentage ??= issue.message;
    } else if (joined.includes("cacheWritesPerMonth")) {
      errors.cacheWritesPerMonth ??= issue.message;
    } else if (joined.includes("storageHoursPerMonth")) {
      errors.storageHoursPerMonth ??= issue.message;
    }
  }

  if (Object.keys(errors).length === 0) {
    errors.simpleTrafficPercentage =
      result.error.issues[0]?.message ?? "Invalid calculation options.";
  }

  return { valid: false, errors };
}

/**
 * Deterministic snapshot key for `(workloads, options)` so editing any workload
 * or calculation option immediately detects stale analysis output.
 */
export function buildAnalysisFingerprint(
  workloads: readonly WorkloadConfig[],
  options: ValidatedCostCalculationOptionsInput
): string {
  return JSON.stringify({ workloads, options });
}

const finiteNumber = z.number().finite();
const nullableFiniteNumber = finiteNumber.nullable();

const pipelineLeverTotalsSchema = z.object({
  downgrade: finiteNumber,
  routing: finiteNumber,
  caching: finiteNumber,
  batch: finiteNumber,
  committedCapacity: finiteNumber,
});

const workloadAnalysisSummarySchema = z.object({
  workload: z.object({ id: z.string().min(1), name: z.string().min(1) }).passthrough(),
  asOfDate: z.string().min(1),
  baselineStatus: z.enum(["ok", "pricing_unavailable"]),
  baselineMonthlyCostUsd: nullableFiniteNumber,
  baselineRates: z.unknown().nullable(),
  selectionResult: z.object({
    status: z.enum(["ok", "no_eligible_model"]),
    candidates: z.array(z.unknown()),
    unpricedSuitableCandidates: z.array(z.unknown()),
    baselineModelId: z.string().nullable(),
    costOrderingApplied: z.boolean(),
    hasPreviewCandidates: z.boolean(),
    reason: z.string().nullable(),
  }),
  standaloneLevers: z.object({
    isAdditive: z.literal(false),
  }).passthrough(),
  combinedPipeline: z.object({
    status: z.enum(["ok", "no_eligible_model", "pricing_unavailable"]),
    isAdditive: z.literal(true),
    optimizedMonthlyCostUsd: nullableFiniteNumber,
    totalMonthlySavingsUsd: nullableFiniteNumber,
    totalSavingsPercentage: nullableFiniteNumber,
    downgrade: z.object({
      status: z.enum([
        "applied",
        "compliance_upgrade",
        "already_optimal",
        "no_eligible_model",
        "pricing_unavailable",
      ]),
      savingsUsd: finiteNumber,
    }).passthrough(),
    routing: z.object({
      savingsUsd: finiteNumber,
      split: z.object({
        simplePercentage: finiteNumber,
        complexPercentage: finiteNumber,
        isDefaultAssumedSplit: z.boolean(),
        disclosure: z.string(),
      }),
    }).passthrough(),
    caching: z.object({ savingsUsd: finiteNumber }).passthrough(),
    batch: z.object({ savingsUsd: finiteNumber }).passthrough(),
    committedCapacity: z.object({ savingsUsd: finiteNumber }).passthrough(),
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
});

export const analyzeWorkloadResponseSchema = z.object({
  summary: z.object({
    asOfDate: z.string().min(1),
    workloads: z.array(workloadAnalysisSummarySchema).min(1),
    pricedWorkloadCount: finiteNumber,
    unpricedWorkloadCount: finiteNumber,
    totalBaselineMonthlyCostUsd: nullableFiniteNumber,
    totalOptimizedMonthlyCostUsd: nullableFiniteNumber,
    totalMonthlySavingsUsd: nullableFiniteNumber,
    totalSavingsPercentage: nullableFiniteNumber,
    pipelineLeverTotalsUsd: pipelineLeverTotalsSchema,
    warnings: z.array(z.string()),
  }),
  meta: z.object({
    asOfDate: z.string().min(1),
    catalogVerifiedDate: z.string().min(1),
    schemaVersion: z.literal(REPORT_SCHEMA_VERSION),
    calculationEngineVersion: z.string().default(COST_ENGINE_VERSION),
    enterpriseAccessVerified: z.boolean(),
    clientAsOfDateIgnored: z.boolean(),
    clientEnterpriseOverrideIgnored: z.boolean(),
  }),
});

export type AnalysisRequestResult =
  | {
      ok: true;
      data: AnalyzeWorkloadResponse;
    }
  | {
      ok: false;
      code: "RATE_LIMITED" | "INVALID_REQUEST" | "INVALID_RESPONSE" | "NETWORK_ERROR" | "SERVER_ERROR";
      message: string;
    };

/**
 * Calls `POST /api/workload/analyze` and strictly validates the returned payload
 * before passing results to Milestone B presentation components.
 */
export async function requestWorkloadAnalysis(params: {
  workloads: readonly WorkloadConfig[];
  options: ValidatedCostCalculationOptionsInput;
  fetchFn?: typeof fetch;
}): Promise<AnalysisRequestResult> {
  const fetchImpl = params.fetchFn ?? fetch;

  let response: Response;
  try {
    response = await fetchImpl("/api/workload/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        workloads: params.workloads,
        options: params.options,
      }),
    });
  } catch {
    return {
      ok: false,
      code: "NETWORK_ERROR",
      message:
        "Unable to reach the cost calculation server. Check your connection and try again.",
    };
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return {
      ok: false,
      code: "INVALID_RESPONSE",
      message: "Received an unreadable response from the cost analysis server.",
    };
  }

  if (!response.ok) {
    const errObj = json as { error?: { code?: string; message?: string } } | null;
    const message =
      errObj?.error?.message ??
      (response.status === 429
        ? "Too many analysis requests. Please wait a moment and try again."
        : "Cost calculation request failed.");

    if (response.status === 429) {
      return { ok: false, code: "RATE_LIMITED", message };
    }
    if (response.status === 400) {
      return { ok: false, code: "INVALID_REQUEST", message };
    }
    return { ok: false, code: "SERVER_ERROR", message };
  }

  const parsed = analyzeWorkloadResponseSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      code: "INVALID_RESPONSE",
      message:
        "Cost analysis response failed schema validation and cannot be displayed safely.",
    };
  }

  return {
    ok: true,
    data: json as AnalyzeWorkloadResponse,
  };
}

export type ReportMutationResult<T> =
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      code:
        | "RATE_LIMITED"
        | "INVALID_REQUEST"
        | "PERSISTENCE_UNAVAILABLE"
        | "INVALID_RESPONSE"
        | "NETWORK_ERROR"
        | "SERVER_ERROR";
      message: string;
    };

async function postJsonReportApi<T>(params: {
  url: string;
  body: unknown;
  responseSchema: z.ZodType<T>;
  fallbackErrorMessage: string;
  invalidResponseMessage: string;
  fetchFn?: typeof fetch;
}): Promise<ReportMutationResult<T>> {
  const fetchImpl = params.fetchFn ?? fetch;

  let response: Response;
  try {
    response = await fetchImpl(params.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(params.body),
    });
  } catch {
    return {
      ok: false,
      code: "NETWORK_ERROR",
      message:
        "Unable to reach the report persistence server. Your analysis remains visible below.",
    };
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return {
      ok: false,
      code: "INVALID_RESPONSE",
      message: "Received an unreadable response from the report server.",
    };
  }

  if (!response.ok) {
    const errObj = json as { error?: { code?: string; message?: string } } | null;
    const message = errObj?.error?.message ?? params.fallbackErrorMessage;

    if (response.status === 429) {
      return { ok: false, code: "RATE_LIMITED", message };
    }
    if (response.status === 400) {
      return { ok: false, code: "INVALID_REQUEST", message };
    }
    if (response.status === 503) {
      return { ok: false, code: "PERSISTENCE_UNAVAILABLE", message };
    }
    return { ok: false, code: "SERVER_ERROR", message };
  }

  const parsed = params.responseSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      code: "INVALID_RESPONSE",
      message: params.invalidResponseMessage,
    };
  }

  return {
    ok: true,
    data: parsed.data,
  };
}

/**
 * Persists a server-recalculated report snapshot via `POST /api/reports`.
 * Only submits validated `workloads` and `options` — never client totals.
 */
export async function requestCreateReport(params: {
  workloads: readonly WorkloadConfig[];
  options: ValidatedCostCalculationOptionsInput;
  fetchFn?: typeof fetch;
}): Promise<ReportMutationResult<CreateReportResponse>> {
  return postJsonReportApi({
    url: "/api/reports",
    body: {
      workloads: params.workloads,
      options: params.options,
    },
    responseSchema: createReportResponseSchema,
    fallbackErrorMessage: "Unable to save your report right now.",
    invalidResponseMessage:
      "Report creation response failed schema validation.",
    fetchFn: params.fetchFn,
  });
}

/**
 * Revokes or rotates a persisted report's private share link using its
 * session `managementToken`.
 */
export async function requestManageReportShare(params: {
  reportId: string;
  action: "revoke" | "rotate";
  managementToken: string;
  fetchFn?: typeof fetch;
}): Promise<ReportMutationResult<ManageReportShareResponse>> {
  return postJsonReportApi({
    url: `/api/reports/${encodeURIComponent(params.reportId)}/share`,
    body: {
      action: params.action,
      managementToken: params.managementToken,
    },
    responseSchema: manageReportShareResponseSchema,
    fallbackErrorMessage: "Unable to update the private share link.",
    invalidResponseMessage:
      "Share management response failed schema validation.",
    fetchFn: params.fetchFn,
  });
}
