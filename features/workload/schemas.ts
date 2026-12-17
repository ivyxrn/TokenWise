import { z } from "zod";
import {
  PROVIDER_IDS,
  getDefaultModelForProvider,
  isValidProviderModelPair,
  type ProviderId,
} from "@/lib/providers";
import type {
  QualityRequirement,
  WorkloadCategory,
  WorkloadConfig,
} from "@/types/workload";

export const WORKLOAD_TASK_OPTIONS: readonly {
  value: WorkloadCategory;
  label: string;
  description: string;
}[] = [
  {
    value: "chat",
    label: "Chat",
    description: "Interactive user conversations or support assistants.",
  },
  {
    value: "classification-extraction",
    label: "Classification / Extraction",
    description: "Structured JSON extraction, tagging, routing, or moderation.",
  },
  {
    value: "summarisation",
    label: "Summarisation",
    description: "Condensing transcripts, documents, tickets, or threads.",
  },
  {
    value: "code-generation",
    label: "Code Generation",
    description: "Synthesizing, refactoring, or reviewing source code.",
  },
  {
    value: "rag-qa",
    label: "RAG / Q&A",
    description: "Grounded answers over retrieved knowledge base chunks.",
  },
  {
    value: "agentic-multistep",
    label: "Agentic / Multi-step",
    description: "Tool-calling loops, planning, and multi-turn workflows.",
  },
] as const;

export const QUALITY_REQUIREMENT_OPTIONS: readonly {
  value: QualityRequirement;
  label: string;
  helper: string;
}[] = [
  {
    value: "must-stay-frontier",
    label: "Must stay frontier",
    helper:
      "Preserve top-tier reasoning and nuance; avoid downgrading to smaller models.",
  },
  {
    value: "good-enough",
    label: "Good enough is fine",
    helper:
      "Open to mid-tier or distilled models when output quality meets acceptance criteria.",
  },
  {
    value: "cheapest-that-works",
    label: "Cheapest that works",
    helper:
      "Optimize aggressively for unit cost using compact, high-throughput models.",
  },
] as const;

export const workloadTaskCategorySchema = z.enum([
  "chat",
  "classification-extraction",
  "summarisation",
  "code-generation",
  "rag-qa",
  "agentic-multistep",
]);

export const qualityRequirementSchema = z.enum([
  "must-stay-frontier",
  "good-enough",
  "cheapest-that-works",
]);

export const workloadProviderSchema = z.enum(PROVIDER_IDS);

export const workloadEntrySchema = z
  .object({
    id: z.string().min(1, "Workload ID is required"),
    name: z
      .string()
      .trim()
      .min(1, "Workload name is required.")
      .max(120, "Workload name must be 120 characters or fewer."),
    provider: workloadProviderSchema,
    model: z.string().trim().min(1, "Select a model for this provider."),
    requestsPerMonth: z
      .number({ error: "Enter a valid number of monthly requests." })
      .int("Monthly requests must be a whole number.")
      .positive("Requests per month must be greater than 0."),
    avgInputTokens: z
      .number({ error: "Enter a valid average input token count." })
      .int("Average input tokens must be a whole number.")
      .min(0, "Average input tokens cannot be negative."),
    avgOutputTokens: z
      .number({ error: "Enter a valid average output token count." })
      .int("Average output tokens must be a whole number.")
      .min(0, "Average output tokens cannot be negative."),
    taskType: workloadTaskCategorySchema,
    qualityRequirement: qualityRequirementSchema,
    repeatedPrefixPercentage: z
      .number({ error: "Enter a valid percentage between 0 and 100." })
      .min(0, "Percentage must be at least 0%.")
      .max(100, "Percentage cannot exceed 100%."),
    batchableRequestsPercentage: z
      .number({ error: "Enter a valid percentage between 0 and 100." })
      .min(0, "Percentage must be at least 0%.")
      .max(100, "Percentage cannot exceed 100%."),
  })
  .superRefine((data, ctx) => {
    if (!isValidProviderModelPair(data.provider, data.model)) {
      ctx.addIssue({
        code: "custom",
        path: ["model"],
        message: "Selected model does not belong to the chosen provider.",
      });
    }
  });

export const workloadCollectionSchema = z
  .array(workloadEntrySchema)
  .min(1, "Add at least one workload before reviewing.");

/**
 * Editable form representation where numeric fields may be temporarily cleared
 * by the user before validation runs.
 */
export interface WorkloadDraft {
  id: string;
  name: string;
  provider: ProviderId | "";
  model: string;
  requestsPerMonth: string;
  avgInputTokens: string;
  avgOutputTokens: string;
  taskType: WorkloadCategory | "";
  qualityRequirement: QualityRequirement | "";
  repeatedPrefixPercentage: string;
  batchableRequestsPercentage: string;
}

export type WorkloadFieldKey = keyof Omit<WorkloadDraft, "id">;
export type WorkloadFieldErrors = Partial<Record<WorkloadFieldKey, string>>;

export interface WorkloadValidationResult {
  valid: boolean;
  data?: WorkloadConfig;
  errors: WorkloadFieldErrors;
}

function parseNumericField(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return Number.NaN;
  }
  return Number(trimmed);
}

export function parseWorkloadDraft(draft: WorkloadDraft): WorkloadValidationResult {
  const errors: WorkloadFieldErrors = {};

  if (!draft.provider) {
    errors.provider = "Select an LLM provider.";
  }

  if (!draft.taskType) {
    errors.taskType = "Select a workload task type.";
  }

  if (!draft.qualityRequirement) {
    errors.qualityRequirement = "Select a quality requirement.";
  }

  const candidate = {
    id: draft.id,
    name: draft.name,
    provider: draft.provider || undefined,
    model: draft.model,
    requestsPerMonth: parseNumericField(draft.requestsPerMonth),
    avgInputTokens: parseNumericField(draft.avgInputTokens),
    avgOutputTokens: parseNumericField(draft.avgOutputTokens),
    taskType: draft.taskType || undefined,
    qualityRequirement: draft.qualityRequirement || undefined,
    repeatedPrefixPercentage: parseNumericField(draft.repeatedPrefixPercentage),
    batchableRequestsPercentage: parseNumericField(
      draft.batchableRequestsPercentage
    ),
  };

  const parsed = workloadEntrySchema.safeParse(candidate);

  if (parsed.success) {
    return {
      valid: true,
      data: parsed.data,
      errors: {},
    };
  }

  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && field !== "id") {
      const key = field as WorkloadFieldKey;
      if (!errors[key]) {
        errors[key] = issue.message;
      }
    }
  }

  return {
    valid: false,
    errors,
  };
}

export function createWorkloadDraft(
  index = 1,
  overrides: Partial<WorkloadDraft> = {}
): WorkloadDraft {
  const defaultProvider: ProviderId = "openai";
  const defaultModel = getDefaultModelForProvider(defaultProvider);

  return {
    id:
      overrides.id ??
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `workload-${Date.now()}-${index}`),
    name: overrides.name ?? "",
    provider: overrides.provider ?? defaultProvider,
    model: overrides.model ?? defaultModel,
    requestsPerMonth: overrides.requestsPerMonth ?? "10000",
    avgInputTokens: overrides.avgInputTokens ?? "1000",
    avgOutputTokens: overrides.avgOutputTokens ?? "300",
    taskType: overrides.taskType ?? "chat",
    qualityRequirement: overrides.qualityRequirement ?? "good-enough",
    repeatedPrefixPercentage: overrides.repeatedPrefixPercentage ?? "0",
    batchableRequestsPercentage: overrides.batchableRequestsPercentage ?? "0",
  };
}

export function getTaskTypeLabel(taskType: WorkloadCategory | ""): string {
  return (
    WORKLOAD_TASK_OPTIONS.find((item) => item.value === taskType)?.label ??
    "Unspecified"
  );
}

export function getQualityRequirementLabel(
  quality: QualityRequirement | ""
): string {
  return (
    QUALITY_REQUIREMENT_OPTIONS.find((item) => item.value === quality)?.label ??
    "Unspecified"
  );
}
