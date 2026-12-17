import { describe, expect, it } from "vitest";
import { MODEL_CATALOG, getCatalogModelById } from "@/lib/model-catalog";
import {
  getUnconfiguredEnterpriseEntitlement,
  isModelAvailableForSelection,
  selectCandidateModelsForWorkload,
} from "@/lib/model-selection";
import type { CatalogModel } from "@/types/model-catalog";

function cloneModel(
  id: string,
  overrides: Partial<CatalogModel>
): CatalogModel {
  const base = getCatalogModelById(id);
  if (!base) {
    throw new Error(`Missing test fixture model: ${id}`);
  }
  return {
    ...base,
    ...overrides,
  };
}

describe("Model quality tiers, availability filtering, and frontier eligibility", () => {
  it("excludes GPT-4.1 from Must stay frontier even though its tier is flagship", () => {
    const gpt41 = getCatalogModelById("gpt-4.1");
    expect(gpt41?.tier).toBe("flagship");
    expect(gpt41?.frontierEligible).toBe(false);

    const result = selectCandidateModelsForWorkload({
      taskType: "code-generation",
      qualityRequirement: "must-stay-frontier",
    });

    expect(result.status).toBe("ok");
    const ids = result.candidates.map((c) => c.model.id);
    expect(ids).not.toContain("gpt-4.1");
    expect(ids).toContain("gpt-6.3-astra");
  });

  it("never qualifies any model marked frontierEligible: false for Must stay frontier", () => {
    const syntheticCatalog: CatalogModel[] = [
      cloneModel("gpt-6.2-sol", {
        tier: "flagship",
        frontierEligible: false,
      }),
      cloneModel("openai/gpt-oss-120b", {
        tier: "flagship",
        frontierEligible: false,
      }),
      cloneModel("gpt-6.3-astra", {
        frontierEligible: true,
      }),
    ];

    const result = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "must-stay-frontier",
      catalog: syntheticCatalog,
    });

    expect(result.status).toBe("ok");
    expect(result.candidates.map((c) => c.model.id)).toEqual(["gpt-6.3-astra"]);
  });

  it("excludes preview models by default and includes them with a preview warning when explicitly allowed", () => {
    const previewModel = getCatalogModelById("qwen/qwen3.8-27b");
    expect(previewModel?.availability).toBe("preview");

    const defaultResult = selectCandidateModelsForWorkload({
      taskType: "classification-extraction",
      qualityRequirement: "good-enough",
    });
    expect(
      defaultResult.candidates.map((c) => c.model.id)
    ).not.toContain("qwen/qwen3.8-27b");

    const allowedResult = selectCandidateModelsForWorkload({
      taskType: "classification-extraction",
      qualityRequirement: "cheapest-that-works",
      allowPreview: true,
    });
    const previewCandidate = allowedResult.candidates.find(
      (c) => c.model.id === "qwen/qwen3.8-27b"
    );
    expect(previewCandidate).toBeDefined();
    expect(previewCandidate?.isPreview).toBe(true);
    expect(previewCandidate?.warningCode).toBe("preview_model");
    expect(previewCandidate?.warning).toMatch(/preview/i);
    expect(previewCandidate?.availabilityNote).toMatch(/preview/i);
    expect(allowedResult.hasPreviewCandidates).toBe(true);
    expect(defaultResult.hasPreviewCandidates).toBe(false);
  });

  it("always excludes deprecated and retired models regardless of options or suitability", () => {
    const syntheticCatalog: CatalogModel[] = [
      cloneModel("claude-sonnet-4", {
        availability: "deprecated",
        frontierEligible: true,
        taskSuitability: {
          chat: "optimal",
          "classification-extraction": "optimal",
          summarisation: "optimal",
          "code-generation": "optimal",
          "rag-qa": "optimal",
          "agentic-multistep": "optimal",
        },
      }),
      cloneModel("claude-3-5-haiku", {
        availability: "retired",
        frontierEligible: false,
        taskSuitability: {
          chat: "optimal",
          "classification-extraction": "optimal",
          summarisation: "optimal",
          "code-generation": "optimal",
          "rag-qa": "optimal",
          "agentic-multistep": "optimal",
        },
      }),
    ];

    for (const qualityRequirement of [
      "must-stay-frontier",
      "good-enough",
      "cheapest-that-works",
    ] as const) {
      const result = selectCandidateModelsForWorkload({
        taskType: "chat",
        qualityRequirement,
        catalog: syntheticCatalog,
        allowPreview: true,
        enterpriseAccess: { enabled: true, hasAccess: true },
      });

      expect(result.status).toBe("no_eligible_model");
      expect(result.candidates).toEqual([]);
    }
  });

  it("excludes enterprise-only models unless server-verified entitlement explicitly includes them", () => {
    const enterpriseLlama = getCatalogModelById("llama-3.1-8b-instant")!;
    expect(enterpriseLlama.availability).toBe("enterprise-only");

    expect(getUnconfiguredEnterpriseEntitlement()).toBeUndefined();
    expect(isModelAvailableForSelection(enterpriseLlama)).toBe(false);
    expect(
      isModelAvailableForSelection(enterpriseLlama, {
        enterpriseAccess: { enabled: true },
      })
    ).toBe(false);
    // Caller-supplied booleans alone must never unlock enterprise-only models
    expect(
      isModelAvailableForSelection(enterpriseLlama, {
        enterpriseAccess: { enabled: true, hasAccess: true },
      })
    ).toBe(false);
    expect(
      isModelAvailableForSelection(enterpriseLlama, {
        enterpriseAccess: {
          enabled: true,
          hasAccess: true,
          verifiedEntitlement: {
            verificationSource: "server_verified",
            accessibleModelIds: ["llama-3.3-70b-versatile"],
          },
        },
      })
    ).toBe(false);
    expect(
      isModelAvailableForSelection(enterpriseLlama, {
        enterpriseAccess: {
          enabled: true,
          verifiedEntitlement: {
            verificationSource: "server_verified",
            accessibleModelIds: ["llama-3.1-8b-instant"],
          },
        },
      })
    ).toBe(true);

    // End-to-end selection check: caller boolean flags do not admit enterprise-only models
    const selectionWithCallerFlagsOnly = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "good-enough",
      enterpriseAccess: { enabled: true, hasAccess: true },
    });
    expect(
      selectionWithCallerFlagsOnly.candidates.some(
        (c) => c.model.availability === "enterprise-only"
      )
    ).toBe(false);
  });

  it("orders Good enough is fine candidates strictly by mid-tier optimal -> mid-tier capable -> smallest optimal -> smallest capable", () => {
    const smallestCapable = cloneModel("gpt-6-luna", {
      id: "test-smallest-capable",
      tier: "smallest",
      taskSuitability: {
        chat: "capable",
        "classification-extraction": "capable",
        summarisation: "capable",
        "code-generation": "capable",
        "rag-qa": "capable",
        "agentic-multistep": "limited",
      },
    });
    const smallestOptimal = cloneModel("zai-org/GLM-5.3-Flash", {
      id: "test-smallest-optimal",
      tier: "smallest",
      taskSuitability: {
        chat: "optimal",
        "classification-extraction": "optimal",
        summarisation: "optimal",
        "code-generation": "optimal",
        "rag-qa": "optimal",
        "agentic-multistep": "limited",
      },
    });
    const midCapable = cloneModel("gpt-4o", {
      id: "test-mid-capable",
      tier: "mid-tier",
      taskSuitability: {
        chat: "capable",
        "classification-extraction": "capable",
        summarisation: "capable",
        "code-generation": "capable",
        "rag-qa": "capable",
        "agentic-multistep": "limited",
      },
    });
    const midOptimal = cloneModel("gpt-6.2-sol", {
      id: "test-mid-optimal",
      tier: "mid-tier",
      taskSuitability: {
        chat: "optimal",
        "classification-extraction": "optimal",
        summarisation: "optimal",
        "code-generation": "optimal",
        "rag-qa": "optimal",
        "agentic-multistep": "capable",
      },
    });

    // Deliberately pass in reverse preference order to verify sorting
    const result = selectCandidateModelsForWorkload({
      taskType: "code-generation",
      qualityRequirement: "good-enough",
      catalog: [smallestCapable, smallestOptimal, midCapable, midOptimal],
    });

    expect(result.status).toBe("ok");
    expect(result.candidates.map((c) => c.model.id)).toEqual([
      "test-mid-optimal",
      "test-mid-capable",
      "test-smallest-optimal",
      "test-smallest-capable",
    ]);
  });

  it("excludes smallest-tier models rated limited by default across quality policies", () => {
    // On agentic-multistep, smallest-tier models (e.g. gpt-6-luna, gemini-3.5-flash-lite, zai-org/GLM-5.3-Flash) are rated "limited"
    const goodEnough = selectCandidateModelsForWorkload({
      taskType: "agentic-multistep",
      qualityRequirement: "good-enough",
    });
    expect(
      goodEnough.candidates.some((c) => c.model.tier === "smallest")
    ).toBe(false);

    const cheapest = selectCandidateModelsForWorkload({
      taskType: "agentic-multistep",
      qualityRequirement: "cheapest-that-works",
    });
    expect(cheapest.candidates.some((c) => c.model.tier === "smallest")).toBe(
      false
    );
  });

  it("never qualifies a flagship frontier-eligible model when it is rated limited for the task", () => {
    const limitedFlagship = cloneModel("gpt-6.3-astra", {
      id: "test-limited-flagship",
      tier: "flagship",
      frontierEligible: true,
      taskSuitability: {
        chat: "optimal",
        "classification-extraction": "optimal",
        summarisation: "optimal",
        "code-generation": "limited",
        "rag-qa": "optimal",
        "agentic-multistep": "limited",
      },
    });

    const result = selectCandidateModelsForWorkload({
      taskType: "code-generation",
      qualityRequirement: "must-stay-frontier",
      catalog: [limitedFlagship],
    });

    expect(result.status).toBe("no_eligible_model");
    expect(result.candidates).toEqual([]);
  });

  it("does not silently fall back to non-frontier models when Must stay frontier has no eligible model", () => {
    const nonFrontierOnly = MODEL_CATALOG.filter((m) => !m.frontierEligible);

    const result = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "must-stay-frontier",
      catalog: nonFrontierOnly,
    });

    expect(result.status).toBe("no_eligible_model");
    expect(result.candidates).toEqual([]);
    expect(result.reason).toBeTruthy();
  });

  it("keeps a non-frontier baseline workload model separate and never falls back to it under Must stay frontier", () => {
    const fullCatalogResult = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "must-stay-frontier",
      baselineModelId: "gpt-4.1",
    });

    expect(fullCatalogResult.status).toBe("ok");
    expect(fullCatalogResult.baselineModelId).toBe("gpt-4.1");
    expect(
      fullCatalogResult.candidates.map((c) => c.model.id)
    ).not.toContain("gpt-4.1");
    expect(
      fullCatalogResult.candidates.every((c) => c.model.frontierEligible)
    ).toBe(true);

    const baselineOnlyCatalog = [
      getCatalogModelById("gpt-4.1")!,
      getCatalogModelById("gpt-6-luna")!,
    ];
    const noFrontierResult = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "must-stay-frontier",
      baselineModelId: "gpt-4.1",
      catalog: baselineOnlyCatalog,
    });

    expect(noFrontierResult.status).toBe("no_eligible_model");
    expect(noFrontierResult.baselineModelId).toBe("gpt-4.1");
    expect(noFrontierResult.candidates).toEqual([]);
  });

  it("uses deterministic model.id tie-breaking across all three selection strategies", () => {
    const frontierZ = cloneModel("gpt-6.3-astra", { id: "z-frontier" });
    const frontierA = cloneModel("gpt-6.3-astra", { id: "a-frontier" });
    const frontierResult = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "must-stay-frontier",
      catalog: [frontierZ, frontierA],
      estimatedCostsByModelId: { "z-frontier": 10, "a-frontier": 10 },
    });
    expect(frontierResult.candidates.map((c) => c.model.id)).toEqual([
      "a-frontier",
      "z-frontier",
    ]);

    const midZ = cloneModel("gpt-6.2-sol", { id: "z-mid" });
    const midA = cloneModel("gpt-6.2-sol", { id: "a-mid" });
    const goodEnoughResult = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "good-enough",
      catalog: [midZ, midA],
    });
    expect(goodEnoughResult.candidates.map((c) => c.model.id)).toEqual([
      "a-mid",
      "z-mid",
    ]);

    const cheapOptimalZ = cloneModel("gpt-6.2-sol", { id: "z-cheap-optimal" });
    const cheapOptimalA = cloneModel("gpt-6.2-sol", { id: "a-cheap-optimal" });
    const cheapCapable = cloneModel("gpt-6-luna", {
      id: "0-cheap-capable",
      taskSuitability: {
        chat: "capable",
        "classification-extraction": "capable",
        summarisation: "capable",
        "code-generation": "capable",
        "rag-qa": "capable",
        "agentic-multistep": "capable",
      },
    });
    const cheapestResult = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "cheapest-that-works",
      catalog: [cheapCapable, cheapOptimalZ, cheapOptimalA],
      estimatedCostsByModelId: {
        "0-cheap-capable": 5,
        "z-cheap-optimal": 5,
        "a-cheap-optimal": 5,
      },
    });
    expect(cheapestResult.candidates.map((c) => c.model.id)).toEqual([
      "a-cheap-optimal",
      "z-cheap-optimal",
      "0-cheap-capable",
    ]);
  });

  it("never treats missing, null, or incomplete pricing as zero cost or cheapest eligible option", () => {
    const pricedModel = cloneModel("gpt-6-luna", { id: "model-priced" });
    const missingFromCostMap = cloneModel("gpt-6.2-sol", {
      id: "model-missing-cost",
    });
    const nullInCostMap = cloneModel("claude-haiku-5-5", {
      id: "model-null-cost",
    });
    const nanInCostMap = cloneModel("gemini-3.8-flash", {
      id: "model-nan-cost",
    });
    const incompleteCatalogPricing = cloneModel("gpt-6-luna", {
      id: "model-incomplete-pricing",
      pricing: {
        ...getCatalogModelById("gpt-6-luna")!.pricing,
        inputPerMillion: null,
      },
    });

    const partialResult = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "cheapest-that-works",
      catalog: [
        incompleteCatalogPricing,
        nullInCostMap,
        nanInCostMap,
        missingFromCostMap,
        pricedModel,
      ],
      estimatedCostsByModelId: {
        "model-priced": 25.0,
        "model-null-cost": null,
        "model-nan-cost": Number.NaN,
        "model-incomplete-pricing": 0.01,
      },
    });

    expect(partialResult.status).toBe("ok");
    expect(partialResult.costOrderingApplied).toBe(true);
    expect(partialResult.candidates.map((c) => c.model.id)).toEqual([
      "model-priced",
    ]);
    expect(partialResult.candidates[0].estimatedCostUsd).toBe(25.0);
    expect(
      partialResult.unpricedSuitableCandidates.map((c) => c.model.id)
    ).toEqual([
      "model-missing-cost",
      "model-nan-cost",
      "model-null-cost",
      "model-incomplete-pricing",
    ]);
    expect(
      partialResult.unpricedSuitableCandidates.every(
        (c) => c.estimatedCostUsd === null
      )
    ).toBe(true);

    // When a provided cost map yields zero valid costs, do not select an unpriced winner
    const allNullCostMapResult = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "cheapest-that-works",
      catalog: [pricedModel],
      estimatedCostsByModelId: { "model-priced": null },
    });
    expect(allNullCostMapResult.status).toBe("no_eligible_model");
    expect(allNullCostMapResult.candidates).toEqual([]);
    expect(allNullCostMapResult.costOrderingApplied).toBe(false);
    expect(
      allNullCostMapResult.unpricedSuitableCandidates.map((c) => c.model.id)
    ).toEqual(["model-priced"]);

    // When the cost map is empty or absent, incomplete catalog pricing is still excluded
    const emptyMapResult = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "cheapest-that-works",
      catalog: [incompleteCatalogPricing, pricedModel],
      estimatedCostsByModelId: {},
    });
    expect(emptyMapResult.status).toBe("ok");
    expect(emptyMapResult.costOrderingApplied).toBe(false);
    expect(emptyMapResult.candidates.map((c) => c.model.id)).toEqual([
      "model-priced",
    ]);
    expect(
      emptyMapResult.unpricedSuitableCandidates.map((c) => c.model.id)
    ).toEqual(["model-incomplete-pricing"]);

    const incompleteOnlyResult = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "cheapest-that-works",
      catalog: [incompleteCatalogPricing],
    });
    expect(incompleteOnlyResult.status).toBe("no_eligible_model");
    expect(incompleteOnlyResult.candidates).toEqual([]);
    expect(
      incompleteOnlyResult.unpricedSuitableCandidates.map((c) => c.model.id)
    ).toEqual(["model-incomplete-pricing"]);

    // Good-enough still identifies suitable models even when pricing is incomplete/unknown
    const goodEnoughUnknownPrice = selectCandidateModelsForWorkload({
      taskType: "chat",
      qualityRequirement: "good-enough",
      catalog: [incompleteCatalogPricing, pricedModel],
    });
    expect(goodEnoughUnknownPrice.status).toBe("ok");
    expect(goodEnoughUnknownPrice.candidates.map((c) => c.model.id)).toEqual([
      "model-priced",
      "model-incomplete-pricing",
    ]);
  });
});
