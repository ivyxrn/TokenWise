import { describe, expect, it } from "vitest";
import {
  createWorkloadDraft,
  parseWorkloadDraft,
  workloadCollectionSchema,
  workloadEntrySchema,
  type WorkloadDraft,
} from "@/features/workload/schemas";
import {
  WORKLOAD_STORAGE_KEY,
  clearWorkloadsStorage,
  loadWorkloadsFromStorage,
  saveWorkloadsToStorage,
} from "@/features/workload/storage";
import {
  PROVIDER_CATALOG,
  getDefaultModelForProvider,
  getModelLabel,
  getModelsForProvider,
  isValidProviderModelPair,
} from "@/lib/providers";

function buildValidDraft(overrides: Partial<WorkloadDraft> = {}): WorkloadDraft {
  return createWorkloadDraft(1, {
    id: "wl-1",
    name: "Customer Support Bot",
    provider: "openai",
    model: "gpt-4o",
    requestsPerMonth: "50000",
    avgInputTokens: "1200",
    avgOutputTokens: "350",
    taskType: "rag-qa",
    qualityRequirement: "good-enough",
    repeatedPrefixPercentage: "60",
    batchableRequestsPercentage: "25",
    ...overrides,
  });
}

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

describe("Provider catalog", () => {
  it("supports all seven required LLM providers with representative models", () => {
    const names = PROVIDER_CATALOG.map((p) => p.name);
    expect(names).toEqual([
      "OpenAI",
      "Anthropic",
      "Google Gemini",
      "Mistral",
      "DeepSeek",
      "Groq",
      "Together AI",
    ]);

    for (const provider of PROVIDER_CATALOG) {
      expect(getModelsForProvider(provider.id).length).toBeGreaterThan(0);
    }
  });
});

describe("Workload Zod validation", () => {
  it("passes validation for valid workload data", () => {
    const result = parseWorkloadDraft(buildValidDraft());

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
    expect(result.data).toMatchObject({
      name: "Customer Support Bot",
      provider: "openai",
      model: "gpt-4o",
      requestsPerMonth: 50000,
      avgInputTokens: 1200,
      avgOutputTokens: 350,
      taskType: "rag-qa",
      qualityRequirement: "good-enough",
      repeatedPrefixPercentage: 60,
      batchableRequestsPercentage: 25,
    });
  });

  it("fails validation when workload name is missing or whitespace", () => {
    const emptyResult = parseWorkloadDraft(buildValidDraft({ name: "   " }));

    expect(emptyResult.valid).toBe(false);
    expect(emptyResult.errors.name).toBeDefined();
  });

  it("fails validation for negative or zero request volume", () => {
    const negativeResult = parseWorkloadDraft(
      buildValidDraft({ requestsPerMonth: "-100" })
    );
    expect(negativeResult.valid).toBe(false);
    expect(negativeResult.errors.requestsPerMonth).toBeDefined();

    const zeroResult = parseWorkloadDraft(
      buildValidDraft({ requestsPerMonth: "0" })
    );
    expect(zeroResult.valid).toBe(false);
    expect(zeroResult.errors.requestsPerMonth).toBeDefined();
  });

  it("fails validation for negative token counts", () => {
    const badInput = parseWorkloadDraft(
      buildValidDraft({ avgInputTokens: "-1" })
    );
    const badOutput = parseWorkloadDraft(
      buildValidDraft({ avgOutputTokens: "-5" })
    );

    expect(badInput.valid).toBe(false);
    expect(badInput.errors.avgInputTokens).toBeDefined();
    expect(badOutput.valid).toBe(false);
    expect(badOutput.errors.avgOutputTokens).toBeDefined();
  });

  it("fails validation when percentages exceed 100 or fall below 0", () => {
    const overPrefix = parseWorkloadDraft(
      buildValidDraft({ repeatedPrefixPercentage: "101" })
    );
    const overBatch = parseWorkloadDraft(
      buildValidDraft({ batchableRequestsPercentage: "150" })
    );
    const underPrefix = parseWorkloadDraft(
      buildValidDraft({ repeatedPrefixPercentage: "-1" })
    );

    expect(overPrefix.valid).toBe(false);
    expect(overPrefix.errors.repeatedPrefixPercentage).toBeDefined();
    expect(overBatch.valid).toBe(false);
    expect(overBatch.errors.batchableRequestsPercentage).toBeDefined();
    expect(underPrefix.valid).toBe(false);
    expect(underPrefix.errors.repeatedPrefixPercentage).toBeDefined();
  });

  it("rejects a model that does not belong to the selected provider", () => {
    const mismatch = parseWorkloadDraft(
      buildValidDraft({
        provider: "anthropic",
        model: "gpt-4o",
      })
    );

    expect(mismatch.valid).toBe(false);
    expect(mismatch.errors.model).toBeDefined();
  });

  it("represents and validates multiple independent workloads", () => {
    const first = parseWorkloadDraft(
      buildValidDraft({
        id: "wl-support",
        name: "Support Assistant",
        provider: "anthropic",
        model: "claude-sonnet-4",
        taskType: "chat",
        qualityRequirement: "must-stay-frontier",
      })
    );

    const second = parseWorkloadDraft(
      buildValidDraft({
        id: "wl-classifier",
        name: "Ticket Router",
        provider: "groq",
        model: "llama-3.1-8b-instant",
        requestsPerMonth: "250000",
        avgInputTokens: "400",
        avgOutputTokens: "40",
        taskType: "classification-extraction",
        qualityRequirement: "cheapest-that-works",
        repeatedPrefixPercentage: "80",
        batchableRequestsPercentage: "0",
      })
    );

    expect(first.valid).toBe(true);
    expect(second.valid).toBe(true);

    const collection = workloadCollectionSchema.safeParse([
      first.data,
      second.data,
    ]);
    expect(collection.success).toBe(true);
    if (collection.success) {
      expect(collection.data).toHaveLength(2);
      expect(collection.data[0].id).not.toBe(collection.data[1].id);
      expect(collection.data[0].provider).toBe("anthropic");
      expect(collection.data[1].provider).toBe("groq");
    }

    // Mutating one entry via schema parse does not affect the other.
    const directParse = workloadEntrySchema.safeParse(first.data);
    expect(directParse.success).toBe(true);
  });
});

describe("Workload localStorage persistence", () => {
  it("saves and restores multiple workloads safely", () => {
    const storage = createMemoryStorage();
    const w1 = buildValidDraft({ id: "w1", name: "Primary Chatbot" });
    const w2 = buildValidDraft({
      id: "w2",
      name: "Nightly Summarizer",
      provider: "google-gemini",
      model: "gemini-2.5-flash",
      taskType: "summarisation",
    });

    saveWorkloadsToStorage(
      { activeWorkloadId: "w2", workloads: [w1, w2] },
      storage
    );

    const loaded = loadWorkloadsFromStorage(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.activeWorkloadId).toBe("w2");
    expect(loaded?.workloads).toHaveLength(2);
    expect(loaded?.workloads[1].name).toBe("Nightly Summarizer");

    clearWorkloadsStorage(storage);
    expect(loadWorkloadsFromStorage(storage)).toBeNull();
  });

  it("ignores malformed or outdated stored payloads safely", () => {
    const storage = createMemoryStorage();
    storage.setItem(WORKLOAD_STORAGE_KEY, "{not valid json");
    expect(loadWorkloadsFromStorage(storage)).toBeNull();

    storage.setItem(
      WORKLOAD_STORAGE_KEY,
      JSON.stringify({ version: 99, workloads: [] })
    );
    expect(loadWorkloadsFromStorage(storage)).toBeNull();
  });

  it("preserves legacy Nightly Ticket Classification (google-gemini / gemini-2.5-pro) and other saved workloads without altering fields", () => {
    const storage = createMemoryStorage();
    const workloadOne = buildValidDraft({
      id: "w-support",
      name: "Customer Support Bot",
      provider: "openai",
      model: "gpt-4.1",
      requestsPerMonth: "50000",
      avgInputTokens: "1000",
      avgOutputTokens: "300",
      taskType: "chat",
      qualityRequirement: "good-enough",
      repeatedPrefixPercentage: "45",
      batchableRequestsPercentage: "10",
    });
    const workloadTwo = buildValidDraft({
      id: "w-nightly",
      name: "Nightly Ticket Classification",
      provider: "google-gemini",
      model: "gemini-2.5-pro",
      requestsPerMonth: "120000",
      avgInputTokens: "850",
      avgOutputTokens: "90",
      taskType: "classification-extraction",
      qualityRequirement: "must-stay-frontier",
      repeatedPrefixPercentage: "70",
      batchableRequestsPercentage: "100",
    });
    const workloadThree = buildValidDraft({
      id: "w-code",
      name: "PR Code Reviewer",
      provider: "anthropic",
      model: "claude-sonnet-4",
      requestsPerMonth: "18000",
      avgInputTokens: "4200",
      avgOutputTokens: "950",
      taskType: "code-generation",
      qualityRequirement: "must-stay-frontier",
      repeatedPrefixPercentage: "55",
      batchableRequestsPercentage: "0",
    });

    saveWorkloadsToStorage(
      {
        activeWorkloadId: "w-nightly",
        workloads: [workloadOne, workloadTwo, workloadThree],
      },
      storage
    );

    const restored = loadWorkloadsFromStorage(storage);
    expect(restored).not.toBeNull();
    expect(restored?.workloads).toHaveLength(3);

    const [r1, r2, r3] = restored!.workloads;
    // Exact preservation of Nightly Ticket Classification without model substitution
    expect(r2.name).toBe("Nightly Ticket Classification");
    expect(r2.provider).toBe("google-gemini");
    expect(r2.model).toBe("gemini-2.5-pro");
    expect(getModelLabel(r2.provider, r2.model)).toBe("Gemini 2.5 Pro");
    expect(r2.requestsPerMonth).toBe("120000");
    expect(r2.avgInputTokens).toBe("850");
    expect(r2.avgOutputTokens).toBe("90");
    expect(r2.qualityRequirement).toBe("must-stay-frontier");
    expect(r2.repeatedPrefixPercentage).toBe("70");
    expect(r2.batchableRequestsPercentage).toBe("100");

    // Other two workloads remain unchanged
    expect(r1).toEqual(workloadOne);
    expect(r3).toEqual(workloadThree);

    // Validation succeeds cleanly for all three workloads
    for (const draft of restored!.workloads) {
      const check = parseWorkloadDraft(draft);
      expect(check.valid).toBe(true);
      expect(check.errors).toEqual({});
    }
  });

  it("ensures provider selection defaults to a valid available model belonging to that provider", () => {
    for (const provider of PROVIDER_CATALOG) {
      const defaultModel = getDefaultModelForProvider(provider.id);
      expect(defaultModel.length).toBeGreaterThan(0);
      expect(isValidProviderModelPair(provider.id, defaultModel)).toBe(true);

      const option = provider.models.find((m) => m.id === defaultModel);
      expect(option?.availability).toBe("available");
    }
  });
});
