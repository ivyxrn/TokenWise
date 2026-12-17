import { describe, expect, it } from "vitest";
import { ROUTES, SITE_CONFIG } from "@/lib/constants";
import { parseEnv } from "@/lib/env";
import { workloadInputSchema } from "@/types/workload";

describe("TokenWise foundational architecture", () => {
  it("defines expected route helpers", () => {
    expect(ROUTES.home).toBe("/");
    expect(ROUTES.workload).toBe("/workload");
    expect(ROUTES.report("demo report")).toBe("/report/demo%20report");
    expect(SITE_CONFIG.name).toBe("TokenWise");
  });

  it("allows empty optional environment variables before integrations are wired", () => {
    const parsed = parseEnv({
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      GEMINI_API_KEY: "",
    });

    expect(parsed.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
    expect(parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBeUndefined();
    expect(parsed.GEMINI_API_KEY).toBeUndefined();
  });

  it("validates structured workload inputs with Zod", () => {
    const result = workloadInputSchema.safeParse({
      title: "Customer Support Assistant",
      taskType: "rag",
      monthlyRequests: 100000,
      avgInputTokens: 1200,
      avgOutputTokens: 350,
      cacheHitRatio: 0.4,
    });

    expect(result.success).toBe(true);
  });
});
