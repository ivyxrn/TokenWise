import { z } from "zod";
import type { ProviderId } from "@/lib/providers";

export const workloadTaskTypeSchema = z.enum([
  "chat",
  "rag",
  "extraction",
  "coding",
  "summarization",
  "classification",
  "custom",
]);

export type WorkloadTaskType = z.infer<typeof workloadTaskTypeSchema>;

export const workloadInputSchema = z.object({
  title: z.string().min(1).max(120),
  taskType: workloadTaskTypeSchema,
  monthlyRequests: z.number().int().positive(),
  avgInputTokens: z.number().int().nonnegative(),
  avgOutputTokens: z.number().int().nonnegative(),
  cacheHitRatio: z.number().min(0).max(1).default(0),
});

export type WorkloadInput = z.infer<typeof workloadInputSchema>;

export type WorkloadCategory =
  | "chat"
  | "classification-extraction"
  | "summarisation"
  | "code-generation"
  | "rag-qa"
  | "agentic-multistep";

export type QualityRequirement =
  | "must-stay-frontier"
  | "good-enough"
  | "cheapest-that-works";

export interface WorkloadConfig {
  id: string;
  name: string;
  provider: ProviderId;
  model: string;
  requestsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  taskType: WorkloadCategory;
  qualityRequirement: QualityRequirement;
  repeatedPrefixPercentage: number;
  batchableRequestsPercentage: number;
}

export interface OptimizationRecommendation {
  id: string;
  title: string;
  description: string;
  category: "model-routing" | "prompt-caching" | "token-reduction" | "batching";
}

export interface CostReportSummary {
  id: string;
  workloadTitle: string;
  createdAt: string;
  recommendations: OptimizationRecommendation[];
}
