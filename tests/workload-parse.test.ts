import { describe, expect, it } from "vitest";
import {
  extractedWorkloadToDraft,
  workloadExtractionResponseSchema,
  type ExtractedWorkload,
} from "@/features/workload/extraction-schemas";
import {
  InMemoryDevBudgetGuard,
  UnconfiguredDurableBudgetGuard,
  createBudgetGuard,
} from "@/lib/ai/budget-guard";
import {
  WorkloadParseError,
  extractWorkloadsFromDescription,
  type GeminiInteractionsClient,
} from "@/lib/ai/gemini-workload-parser";
import { handleParseWorkloadPost } from "@/lib/ai/parse-route-handler";
import {
  FixedWindowRateLimiter,
  resolveClientIp,
} from "@/lib/ai/rate-limit";

function createValidExtractedWorkload(
  overrides: Partial<ExtractedWorkload> = {}
): ExtractedWorkload {
  return {
    workloadName: {
      value: "Customer Support Bot",
      provenance: "provided",
      note: null,
    },
    provider: {
      value: "openai",
      provenance: "inferred",
      note: "Inferred from GPT-4.1 model mention",
    },
    model: {
      value: "gpt-4.1",
      provenance: "provided",
      note: null,
    },
    unresolvedModelName: null,
    requestsPerMonth: {
      value: 50000,
      provenance: "provided",
      note: null,
    },
    inputTokensPerRequest: {
      value: 1000,
      provenance: "provided",
      note: null,
    },
    outputTokensPerRequest: {
      value: 300,
      provenance: "provided",
      note: null,
    },
    taskType: {
      value: "chat",
      provenance: "inferred",
      note: "Inferred from interactive conversations",
    },
    qualityRequirement: {
      value: null,
      provenance: "missing",
      note: null,
    },
    repeatedPrefixPercentage: {
      value: null,
      provenance: "missing",
      note: null,
    },
    batchEligiblePercentage: {
      value: null,
      provenance: "missing",
      note: null,
    },
    ...overrides,
  };
}

function createMockGeminiClient(outputText: string): GeminiInteractionsClient {
  return {
    interactions: {
      create: async () => ({ output_text: outputText }),
    },
  };
}

function createFailingGeminiClient(error: unknown): GeminiInteractionsClient {
  return {
    interactions: {
      create: async () => {
        throw error;
      },
    },
  };
}

describe("Gemini extraction Zod validation", () => {
  it("1. validates a valid workload extraction response", async () => {
    const payload = {
      workloads: [createValidExtractedWorkload()],
    };

    const result = await extractWorkloadsFromDescription(
      "We run a customer support chatbot using GPT-4.1...",
      {
        client: createMockGeminiClient(JSON.stringify(payload)),
        model: "gemini-4-hydrogen",
      }
    );

    expect(result.modelUsed).toBe("gemini-4-hydrogen");
    expect(result.data.workloads).toHaveLength(1);
    expect(result.data.workloads[0].requestsPerMonth).toEqual({
      value: 50000,
      provenance: "provided",
      note: null,
    });
  });

  it("2. rejects extraction responses missing required fields", () => {
    const incomplete = {
      workloads: [
        {
          workloadName: { value: "Bot", provenance: "provided", note: null },
        },
      ],
    };

    const parsed = workloadExtractionResponseSchema.safeParse(incomplete);
    expect(parsed.success).toBe(false);
  });

  it("3. rejects invalid provider or taskType values", () => {
    const invalidProvider = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          provider: {
            value: "unsupported-cloud" as unknown as "openai",
            provenance: "provided",
            note: null,
          },
        }),
      ],
    });
    expect(invalidProvider.success).toBe(false);

    const invalidTask = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          taskType: {
            value: "image-generation" as unknown as "chat",
            provenance: "provided",
            note: null,
          },
        }),
      ],
    });
    expect(invalidTask.success).toBe(false);
  });

  it("4. rejects invalid numerical values (zero/negative/over-100%)", () => {
    const zeroRequests = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          requestsPerMonth: { value: 0, provenance: "provided", note: null },
        }),
      ],
    });
    expect(zeroRequests.success).toBe(false);

    const negativeTokens = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          inputTokensPerRequest: {
            value: -50,
            provenance: "provided",
            note: null,
          },
        }),
      ],
    });
    expect(negativeTokens.success).toBe(false);

    const overHundredPct = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          repeatedPrefixPercentage: {
            value: 120,
            provenance: "inferred",
            note: null,
          },
        }),
      ],
    });
    expect(overHundredPct.success).toBe(false);
  });

  it("5. preserves inferred field provenance accurately", () => {
    const parsed = workloadExtractionResponseSchema.safeParse({
      workloads: [createValidExtractedWorkload()],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.workloads[0].provider.provenance).toBe("inferred");
      expect(parsed.data.workloads[0].taskType.provenance).toBe("inferred");
      expect(parsed.data.workloads[0].taskType.value).toBe("chat");
    }
  });

  it("6. ensures missing values stay null and are never fabricated", () => {
    const validMissing = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          outputTokensPerRequest: {
            value: null,
            provenance: "missing",
            note: null,
          },
        }),
      ],
    });
    expect(validMissing.success).toBe(true);

    // Reject a field marked "missing" that still contains a fabricated number
    const fabricatedMissing = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          outputTokensPerRequest: {
            value: 250,
            provenance: "missing",
            note: null,
          },
        }),
      ],
    });
    expect(fabricatedMissing.success).toBe(false);

    // Reject a field marked "provided" with a null value
    const nullProvided = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          outputTokensPerRequest: {
            value: null,
            provenance: "provided",
            note: null,
          },
        }),
      ],
    });
    expect(nullProvided.success).toBe(false);
  });

  it("preserves unresolved model names without silently substituting catalog models", () => {
    const unresolved = createValidExtractedWorkload({
      provider: { value: null, provenance: "missing", note: null },
      model: { value: null, provenance: "missing", note: null },
      unresolvedModelName: "custom-llama-99",
    });

    const parsed = workloadExtractionResponseSchema.safeParse({
      workloads: [unresolved],
    });
    expect(parsed.success).toBe(true);

    // Reject unsupported model IDs placed directly in model.value
    const fabricatedModel = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          model: {
            value: "invented-model-99",
            provenance: "provided",
            note: null,
          },
        }),
      ],
    });
    expect(fabricatedModel.success).toBe(false);

    // Reject cross-provider mismatches consistently with manual validation
    const crossProviderMismatch = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          provider: { value: "google-gemini", provenance: "provided", note: null },
          model: { value: "gpt-4o", provenance: "provided", note: null },
        }),
      ],
    });
    expect(crossProviderMismatch.success).toBe(false);

    // Allow legacy catalog models under their matching provider when extracted/migrated
    const legacyGemini = workloadExtractionResponseSchema.safeParse({
      workloads: [
        createValidExtractedWorkload({
          workloadName: {
            value: "Nightly Ticket Classification",
            provenance: "provided",
            note: null,
          },
          provider: { value: "google-gemini", provenance: "provided", note: null },
          model: { value: "gemini-2.5-pro", provenance: "provided", note: null },
        }),
      ],
    });
    expect(legacyGemini.success).toBe(true);
  });

  it("7. rejects invalid JSON or empty Gemini responses", async () => {
    await expect(
      extractWorkloadsFromDescription("Support bot", {
        client: createMockGeminiClient("not-json{"),
      })
    ).rejects.toMatchObject({
      code: "INVALID_AI_RESPONSE",
      statusCode: 502,
    });

    await expect(
      extractWorkloadsFromDescription("Support bot", {
        client: createMockGeminiClient("   "),
      })
    ).rejects.toMatchObject({
      code: "INVALID_AI_RESPONSE",
      statusCode: 502,
    });

    await expect(
      extractWorkloadsFromDescription("Support bot", {
        client: createMockGeminiClient(JSON.stringify({ workloads: [] })),
      })
    ).rejects.toBeInstanceOf(WorkloadParseError);
  });

  it("10. handles multiple extracted workloads and converts them to drafts without inventing missing numbers", async () => {
    const first = createValidExtractedWorkload();
    const second = createValidExtractedWorkload({
      workloadName: {
        value: "Nightly Summarizer",
        provenance: "provided",
        note: null,
      },
      provider: { value: "anthropic", provenance: "provided", note: null },
      model: { value: "claude-3-5-haiku", provenance: "provided", note: null },
      requestsPerMonth: { value: 12000, provenance: "provided", note: null },
      inputTokensPerRequest: {
        value: 3500,
        provenance: "provided",
        note: null,
      },
      outputTokensPerRequest: {
        value: null,
        provenance: "missing",
        note: null,
      },
      taskType: { value: "summarisation", provenance: "inferred", note: null },
      batchEligiblePercentage: {
        value: 100,
        provenance: "inferred",
        note: "Nightly batch job",
      },
    });

    const result = await extractWorkloadsFromDescription(
      "We have a GPT-4.1 chatbot and a nightly Claude 3.5 Haiku summarizer.",
      {
        client: createMockGeminiClient(
          JSON.stringify({ workloads: [first, second] })
        ),
      }
    );

    expect(result.data.workloads).toHaveLength(2);

    const draftTwo = extractedWorkloadToDraft(result.data.workloads[1], 2);
    expect(draftTwo.name).toBe("Nightly Summarizer");
    expect(draftTwo.provider).toBe("anthropic");
    expect(draftTwo.model).toBe("claude-3-5-haiku");
    expect(draftTwo.avgOutputTokens).toBe("");
    expect(draftTwo.batchableRequestsPercentage).toBe("100");
  });
});

describe("POST /api/workload/parse handler and security controls", () => {
  it("8. returns graceful fallback error when Gemini fails and never leaks secrets", async () => {
    const request = new Request("http://localhost/api/workload/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description: "Support chatbot handling 10,000 requests/month.",
      }),
    });

    const response = await handleParseWorkloadPost(request, {
      rateLimiter: new FixedWindowRateLimiter(10),
      budgetGuard: new InMemoryDevBudgetGuard(10),
      extractOptions: {
        client: createFailingGeminiClient(
          new Error("Internal upstream failure with secret AIzaFakeKey123")
        ),
      },
    });

    expect(response.status).toBe(502);
    const json = (await response.json()) as {
      error: { code: string; message: string };
    };
    expect(json.error.code).toBe("UPSTREAM_ERROR");
    expect(json.error.message).toContain("configure your workload manually");
    expect(json.error.message).not.toContain("AIzaFakeKey123");
  });

  it("handles Gemini timeouts cleanly with HTTP 504", async () => {
    const timeoutErr = new Error("Request timed out");
    timeoutErr.name = "AbortError";

    const request = new Request("http://localhost/api/workload/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description: "Support chatbot handling 10,000 requests/month.",
      }),
    });

    const response = await handleParseWorkloadPost(request, {
      rateLimiter: new FixedWindowRateLimiter(10),
      budgetGuard: new InMemoryDevBudgetGuard(10),
      extractOptions: {
        client: createFailingGeminiClient(timeoutErr),
      },
    });

    expect(response.status).toBe(504);
  });

  it("9. rejects empty and over-4000-character descriptions with HTTP 400", async () => {
    const emptyReq = new Request("http://localhost/api/workload/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "   " }),
    });

    const emptyRes = await handleParseWorkloadPost(emptyReq, {
      rateLimiter: new FixedWindowRateLimiter(10),
      budgetGuard: new InMemoryDevBudgetGuard(10),
    });
    expect(emptyRes.status).toBe(400);

    const tooLongReq = new Request("http://localhost/api/workload/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "a".repeat(4001) }),
    });

    const tooLongRes = await handleParseWorkloadPost(tooLongReq, {
      rateLimiter: new FixedWindowRateLimiter(10),
      budgetGuard: new InMemoryDevBudgetGuard(10),
    });
    expect(tooLongRes.status).toBe(400);
  });

  it("enforces rate limits and ignores untrusted X-Forwarded-For headers", async () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.99" });
    expect(resolveClientIp(headers, false)).toBe("untrusted-proxy-bucket");
    expect(resolveClientIp(headers, true)).toBe("203.0.113.99");

    const limiter = new FixedWindowRateLimiter(1);
    const makeReq = () =>
      new Request("http://localhost/api/workload/parse", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200)}`,
        },
        body: JSON.stringify({ description: "Simple chat bot" }),
      });

    const first = await handleParseWorkloadPost(makeReq(), {
      rateLimiter: limiter,
      budgetGuard: new InMemoryDevBudgetGuard(10),
      trustProxyHeaders: false,
      extractOptions: {
        client: createMockGeminiClient(
          JSON.stringify({ workloads: [createValidExtractedWorkload()] })
        ),
      },
    });
    expect(first.status).toBe(200);

    const second = await handleParseWorkloadPost(makeReq(), {
      rateLimiter: limiter,
      budgetGuard: new InMemoryDevBudgetGuard(10),
      trustProxyHeaders: false,
      extractOptions: {
        client: createMockGeminiClient(
          JSON.stringify({ workloads: [createValidExtractedWorkload()] })
        ),
      },
    });
    expect(second.status).toBe(429);
  });

  it("fails closed in production when no durable daily budget store is configured", async () => {
    const prodGuard = createBudgetGuard({
      nodeEnv: "production",
      dailyLimit: 50,
    });
    expect(prodGuard).toBeInstanceOf(UnconfiguredDurableBudgetGuard);

    const request = new Request("http://localhost/api/workload/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "Simple chat bot" }),
    });

    const response = await handleParseWorkloadPost(request, {
      rateLimiter: new FixedWindowRateLimiter(10),
      budgetGuard: prodGuard,
    });

    expect(response.status).toBe(503);
    const json = (await response.json()) as { error: { code: string } };
    expect(json.error.code).toBe("BUDGET_GUARD_UNCONFIGURED");
  });
});
