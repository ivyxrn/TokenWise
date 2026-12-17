import { z } from "zod";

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
