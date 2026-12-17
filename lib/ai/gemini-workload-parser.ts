import { GoogleGenAI } from "@google/genai";
import {
  GEMINI_EXTRACTION_JSON_SCHEMA,
  workloadExtractionResponseSchema,
  type WorkloadExtractionResponse,
} from "@/features/workload/extraction-schemas";
import {
  WORKLOAD_EXTRACTION_SYSTEM_PROMPT,
  buildWorkloadExtractionUserPrompt,
} from "@/lib/ai/prompts";
import { DEFAULT_GEMINI_MODEL } from "@/lib/env";

export type WorkloadParseErrorCode =
  | "MISSING_API_KEY"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "INVALID_AI_RESPONSE"
  | "VALIDATION_FAILED"
  | "UPSTREAM_ERROR";

export class WorkloadParseError extends Error {
  readonly code: WorkloadParseErrorCode;
  readonly statusCode: number;
  readonly publicMessage: string;

  constructor(
    code: WorkloadParseErrorCode,
    statusCode: number,
    publicMessage: string
  ) {
    super(publicMessage);
    this.name = "WorkloadParseError";
    this.code = code;
    this.statusCode = statusCode;
    this.publicMessage = publicMessage;
  }
}

export interface GeminiInteractionsClient {
  interactions: {
    create(
      body: {
        model: string;
        input: string;
        system_instruction?: string;
        store?: boolean;
        generation_config?: {
          temperature?: number;
          max_output_tokens?: number;
        };
        response_format?: {
          type: "text";
          mime_type: "application/json";
          schema: Record<string, unknown>;
        };
      },
      options?: {
        timeout_ms?: number;
      }
    ): Promise<{ output_text?: string }>;
  };
}

export interface ExtractWorkloadsOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  client?: GeminiInteractionsClient;
}

export interface ExtractWorkloadsResult {
  data: WorkloadExtractionResponse;
  modelUsed: string;
}

const DEFAULT_TIMEOUT_MS = 15_000;

function mapUpstreamError(error: unknown): WorkloadParseError {
  if (error instanceof WorkloadParseError) {
    return error;
  }

  const errObj =
    error && typeof error === "object"
      ? (error as { status?: number; statusCode?: number; message?: string; name?: string })
      : null;

  const status = errObj?.status ?? errObj?.statusCode;
  const message = errObj?.message?.toLowerCase() ?? "";
  const name = errObj?.name?.toLowerCase() ?? "";

  if (
    name.includes("timeout") ||
    name.includes("abort") ||
    message.includes("timeout") ||
    message.includes("timed out")
  ) {
    return new WorkloadParseError(
      "TIMEOUT",
      504,
      "AI extraction timed out. Please try again or configure your workload manually."
    );
  }

  if (status === 429 || message.includes("rate limit") || message.includes("quota")) {
    return new WorkloadParseError(
      "RATE_LIMITED",
      429,
      "AI intake is currently rate-limited. Please wait a moment or configure your workload manually."
    );
  }

  if (
    status === 401 ||
    status === 403 ||
    message.includes("api key") ||
    message.includes("unauthorized")
  ) {
    return new WorkloadParseError(
      "UPSTREAM_ERROR",
      503,
      "AI intake is temporarily unavailable. You can configure your workload manually instead."
    );
  }

  return new WorkloadParseError(
    "UPSTREAM_ERROR",
    502,
    "AI intake is temporarily unavailable. You can configure your workload manually instead."
  );
}

export async function extractWorkloadsFromDescription(
  description: string,
  options: ExtractWorkloadsOptions = {}
): Promise<ExtractWorkloadsResult> {
  const model = options.model ?? process.env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let client = options.client;
  if (!client) {
    const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim().length === 0) {
      throw new WorkloadParseError(
        "MISSING_API_KEY",
        503,
        "AI intake is not configured right now. You can configure your workload manually instead."
      );
    }
    client = new GoogleGenAI({ apiKey }) as unknown as GeminiInteractionsClient;
  }

  let rawText: string | undefined;
  try {
    const interaction = await client.interactions.create(
      {
        model,
        system_instruction: WORKLOAD_EXTRACTION_SYSTEM_PROMPT,
        input: buildWorkloadExtractionUserPrompt(description),
        store: false,
        generation_config: {
          temperature: 0,
          max_output_tokens: 4096,
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: GEMINI_EXTRACTION_JSON_SCHEMA,
        },
      },
      {
        timeout_ms: timeoutMs,
      }
    );
    rawText = interaction.output_text;
  } catch (error) {
    throw mapUpstreamError(error);
  }

  if (!rawText || rawText.trim().length === 0) {
    throw new WorkloadParseError(
      "INVALID_AI_RESPONSE",
      502,
      "AI intake returned an empty response. Please try again or configure your workload manually."
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new WorkloadParseError(
      "INVALID_AI_RESPONSE",
      502,
      "AI intake returned an invalid structured response. Please try again or configure your workload manually."
    );
  }

  const validated = workloadExtractionResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new WorkloadParseError(
      "VALIDATION_FAILED",
      502,
      "Extracted workload data failed schema validation. Please refine your description or configure manually."
    );
  }

  return {
    data: validated.data,
    modelUsed: model,
  };
}
