import { z } from "zod";
import {
  createWorkloadDraft,
  qualityRequirementSchema,
  workloadProviderSchema,
  workloadTaskCategorySchema,
  type WorkloadDraft,
} from "@/features/workload/schemas";
import {
  PROVIDER_IDS,
  getModelsForProvider,
  isValidProviderModelPair,
} from "@/lib/providers";

export const provenanceSchema = z.enum(["provided", "inferred", "missing"]);
export type FieldProvenance = z.infer<typeof provenanceSchema>;

function extractedFieldSchema<V>(valueSchema: z.ZodType<V>) {
  return z
    .object({
      value: valueSchema.nullable(),
      provenance: provenanceSchema,
      note: z.string().trim().max(240).nullable().optional(),
    })
    .superRefine((field, ctx) => {
      if (field.provenance === "missing" && field.value !== null) {
        ctx.addIssue({
          code: "custom",
          path: ["value"],
          message: 'Fields marked "missing" must have a null value.',
        });
      }
      if (field.provenance !== "missing" && field.value === null) {
        ctx.addIssue({
          code: "custom",
          path: ["value"],
          message:
            'Fields marked "provided" or "inferred" must include a non-null value.',
        });
      }
    });
}

export const extractedWorkloadSchema = z
  .object({
    workloadName: extractedFieldSchema(z.string().trim().min(1).max(120)),
    provider: extractedFieldSchema(workloadProviderSchema),
    model: extractedFieldSchema(z.string().trim().min(1).max(120)),
    unresolvedModelName: z.string().trim().min(1).max(120).nullable().optional(),
    requestsPerMonth: extractedFieldSchema(
      z.number().finite().int().positive()
    ),
    inputTokensPerRequest: extractedFieldSchema(
      z.number().finite().int().min(0)
    ),
    outputTokensPerRequest: extractedFieldSchema(
      z.number().finite().int().min(0)
    ),
    taskType: extractedFieldSchema(workloadTaskCategorySchema),
    qualityRequirement: extractedFieldSchema(qualityRequirementSchema),
    repeatedPrefixPercentage: extractedFieldSchema(
      z.number().finite().min(0).max(100)
    ),
    batchEligiblePercentage: extractedFieldSchema(
      z.number().finite().min(0).max(100)
    ),
  })
  .superRefine((workload, ctx) => {
    const providerId = workload.provider.value;
    const modelId = workload.model.value;

    if (modelId !== null && providerId === null) {
      ctx.addIssue({
        code: "custom",
        path: ["model", "value"],
        message: "A model cannot be set without a supported provider.",
      });
      return;
    }

    if (
      providerId !== null &&
      modelId !== null &&
      !isValidProviderModelPair(providerId, modelId)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["model", "value"],
        message:
          "Extracted model ID must belong to the selected provider catalog or be left null with unresolvedModelName.",
      });
    }
  });

export type ExtractedWorkload = z.infer<typeof extractedWorkloadSchema>;

export const workloadExtractionResponseSchema = z.object({
  workloads: z.array(extractedWorkloadSchema).min(1).max(10),
});

export type WorkloadExtractionResponse = z.infer<
  typeof workloadExtractionResponseSchema
>;

export const MAX_DESCRIPTION_LENGTH = 4000;

export const parseWorkloadRequestSchema = z.object({
  description: z
    .string({ error: "Provide a plain-English workload description." })
    .trim()
    .min(1, "Workload description cannot be empty.")
    .max(
      MAX_DESCRIPTION_LENGTH,
      `Workload description must be ${MAX_DESCRIPTION_LENGTH.toLocaleString()} characters or fewer.`
    ),
});

export type ParseWorkloadRequest = z.infer<typeof parseWorkloadRequestSchema>;

function jsonSchemaField(valueSchema: Record<string, unknown>) {
  return {
    type: "object",
    properties: {
      value: valueSchema,
      provenance: {
        type: "string",
        enum: ["provided", "inferred", "missing"],
      },
      note: {
        type: ["string", "null"],
      },
    },
    required: ["value", "provenance", "note"],
  };
}

const ALL_MODEL_IDS = PROVIDER_IDS.flatMap((providerId) =>
  getModelsForProvider(providerId).map((model) => model.id)
);

/**
 * JSON Schema passed to Gemini Interactions API (`response_format.schema`).
 * Strict domain invariants (e.g. provider-model pairing and provenance consistency)
 * are enforced afterward via `workloadExtractionResponseSchema`.
 */
export const GEMINI_EXTRACTION_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    workloads: {
      type: "array",
      items: {
        type: "object",
        properties: {
          workloadName: jsonSchemaField({ type: ["string", "null"] }),
          provider: jsonSchemaField({
            type: ["string", "null"],
            enum: [...PROVIDER_IDS, null],
          }),
          model: jsonSchemaField({
            type: ["string", "null"],
            enum: [...ALL_MODEL_IDS, null],
          }),
          unresolvedModelName: { type: ["string", "null"] },
          requestsPerMonth: jsonSchemaField({ type: ["integer", "null"] }),
          inputTokensPerRequest: jsonSchemaField({ type: ["integer", "null"] }),
          outputTokensPerRequest: jsonSchemaField({ type: ["integer", "null"] }),
          taskType: jsonSchemaField({
            type: ["string", "null"],
            enum: [
              "chat",
              "classification-extraction",
              "summarisation",
              "code-generation",
              "rag-qa",
              "agentic-multistep",
              null,
            ],
          }),
          qualityRequirement: jsonSchemaField({
            type: ["string", "null"],
            enum: [
              "must-stay-frontier",
              "good-enough",
              "cheapest-that-works",
              null,
            ],
          }),
          repeatedPrefixPercentage: jsonSchemaField({
            type: ["number", "null"],
          }),
          batchEligiblePercentage: jsonSchemaField({
            type: ["number", "null"],
          }),
        },
        required: [
          "workloadName",
          "provider",
          "model",
          "unresolvedModelName",
          "requestsPerMonth",
          "inputTokensPerRequest",
          "outputTokensPerRequest",
          "taskType",
          "qualityRequirement",
          "repeatedPrefixPercentage",
          "batchEligiblePercentage",
        ],
      },
    },
  },
  required: ["workloads"],
};

export interface EditableExtractedWorkload {
  id: string;
  extracted: ExtractedWorkload;
}

export function extractedWorkloadToDraft(
  item: ExtractedWorkload,
  index = 1
): WorkloadDraft {
  return createWorkloadDraft(index, {
    name: item.workloadName.value ?? "",
    provider: item.provider.value ?? "",
    model: item.model.value ?? "",
    requestsPerMonth:
      item.requestsPerMonth.value !== null
        ? String(item.requestsPerMonth.value)
        : "",
    avgInputTokens:
      item.inputTokensPerRequest.value !== null
        ? String(item.inputTokensPerRequest.value)
        : "",
    avgOutputTokens:
      item.outputTokensPerRequest.value !== null
        ? String(item.outputTokensPerRequest.value)
        : "",
    taskType: item.taskType.value ?? "",
    qualityRequirement: item.qualityRequirement.value ?? "",
    repeatedPrefixPercentage:
      item.repeatedPrefixPercentage.value !== null
        ? String(item.repeatedPrefixPercentage.value)
        : "",
    batchableRequestsPercentage:
      item.batchEligiblePercentage.value !== null
        ? String(item.batchEligiblePercentage.value)
        : "",
  });
}

export function countMissingExtractedFields(item: ExtractedWorkload): number {
  const fields = [
    item.workloadName,
    item.provider,
    item.model,
    item.requestsPerMonth,
    item.inputTokensPerRequest,
    item.outputTokensPerRequest,
    item.taskType,
    item.qualityRequirement,
    item.repeatedPrefixPercentage,
    item.batchEligiblePercentage,
  ];
  return fields.filter((field) => field.provenance === "missing").length;
}
