import { describe, expect, it } from "vitest";
import {
  MODEL_CATALOG,
  getCatalogModelById,
  getCatalogModelsByProvider,
} from "@/lib/model-catalog";
import { PROVIDER_CATALOG, PROVIDER_IDS } from "@/lib/providers";

describe("Verified Model & Pricing Catalogue", () => {
  it("represents all required proprietary and open-weight provider categories", () => {
    const providerIds = new Set(MODEL_CATALOG.map((m) => m.providerId));
    for (const required of PROVIDER_IDS) {
      expect(providerIds.has(required)).toBe(true);
    }

    const openWeightHosts = PROVIDER_CATALOG.filter(
      (p) => p.category === "open-weight-host"
    );
    expect(openWeightHosts.length).toBeGreaterThanOrEqual(1);
    expect(openWeightHosts.map((p) => p.id)).toEqual(
      expect.arrayContaining(["groq", "together-ai"])
    );
  });

  it("provides flagship, mid-tier, and smallest models where available per provider", () => {
    const providersWithAllThreeTiers = [
      "openai",
      "anthropic",
      "google-gemini",
      "mistral",
      "groq",
      "together-ai",
    ] as const;

    for (const providerId of providersWithAllThreeTiers) {
      const activeModels = getCatalogModelsByProvider(providerId).filter(
        (m) => m.availability === "available" || m.availability === "preview"
      );
      const tiers = new Set(activeModels.map((m) => m.tier));
      expect(tiers.has("flagship")).toBe(true);
      expect(tiers.has("mid-tier")).toBe(true);
      expect(tiers.has("smallest")).toBe(true);
    }

    // DeepSeek officially provides two active API tiers (flagship + flash mid-tier)
    const deepSeekActive = getCatalogModelsByProvider("deepseek").filter(
      (m) => m.availability === "available"
    );
    const deepSeekTiers = new Set(deepSeekActive.map((m) => m.tier));
    expect(deepSeekTiers.has("flagship")).toBe(true);
    expect(deepSeekTiers.has("mid-tier")).toBe(true);
  });

  it("enforces globally unique model IDs", () => {
    const ids = MODEL_CATALOG.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("never stores negative prices across standard, long-context, cache, or batch fields", () => {
    for (const model of MODEL_CATALOG) {
      const numericFields = [
        model.pricing.inputPerMillion,
        model.pricing.outputPerMillion,
        model.pricing.longContextInputPerMillion,
        model.pricing.longContextOutputPerMillion,
        model.pricing.caching.cachedInputPerMillion,
        model.pricing.caching.cacheWritePerMillion,
        model.pricing.caching.cacheWriteExtendedPerMillion,
        model.pricing.caching.cacheStoragePerMillionPerHour,
        model.pricing.batch.discountPercent,
        model.pricing.batch.batchInputPerMillion,
        model.pricing.batch.batchOutputPerMillion,
      ];

      for (const value of numericFields) {
        if (value !== null) {
          expect(value).toBeGreaterThanOrEqual(0);
          expect(Number.isFinite(value)).toBe(true);
        }
      }
    }
  });

  it("handles missing pricing safely via null for retired, deprecated, and enterprise-only models", () => {
    const retiredHaiku = getCatalogModelById("claude-3-5-haiku");
    expect(retiredHaiku?.availability).toBe("retired");
    expect(retiredHaiku?.pricing.inputPerMillion).toBeNull();
    expect(retiredHaiku?.pricing.outputPerMillion).toBeNull();

    const deprecatedGemini = getCatalogModelById("gemini-2.5-flash");
    expect(deprecatedGemini?.availability).toBe("deprecated");
    expect(deprecatedGemini?.pricing.inputPerMillion).toBeNull();

    const enterpriseLlama = getCatalogModelById("llama-3.1-8b-instant");
    expect(enterpriseLlama?.availability).toBe("enterprise-only");
    expect(enterpriseLlama?.pricing.inputPerMillion).toBeNull();
    expect(enterpriseLlama?.pricing.outputPerMillion).toBeNull();
  });

  it("includes USD per-million metadata, official source URLs, and verification dates on every model", () => {
    for (const model of MODEL_CATALOG) {
      expect(typeof model.frontierEligible).toBe("boolean");
      expect(model.pricing.currency).toBe("USD");
      expect(model.pricing.unit).toBe("per_million_tokens");
      expect(model.officialPricingSourceUrl).toMatch(/^https:\/\//);
      expect(model.lastVerifiedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(model.supportedTaskTypes.length).toBe(6);
    }

    const glmFlash = getCatalogModelById("zai-org/GLM-5.3-Flash");
    expect(glmFlash?.tier).toBe("smallest");
    expect(glmFlash?.frontierEligible).toBe(false);
    expect(glmFlash?.taskSuitability["code-generation"]).toBe("capable");
  });

  it("never represents unsupported caching or batch features as free ($0)", () => {
    for (const model of MODEL_CATALOG) {
      if (!model.pricing.caching.supported) {
        expect(model.pricing.caching.mode).toBe("unsupported");
        expect(model.pricing.caching.cachedInputPerMillion).toBeNull();
        expect(model.pricing.caching.cacheWritePerMillion).toBeNull();
      } else {
        expect(model.pricing.caching.mode).not.toBe("unsupported");
        expect(model.pricing.caching.cachedInputPerMillion).not.toBeNull();
      }

      if (!model.pricing.batch.supported) {
        expect(model.pricing.batch.discountPercent).toBeNull();
        expect(model.pricing.batch.batchInputPerMillion).toBeNull();
        expect(model.pricing.batch.batchOutputPerMillion).toBeNull();
      } else if (
        model.pricing.inputPerMillion !== null &&
        model.pricing.outputPerMillion !== null
      ) {
        expect(model.pricing.batch.batchInputPerMillion).toBeGreaterThan(0);
        expect(model.pricing.batch.batchOutputPerMillion).toBeGreaterThan(0);
      }
    }

    // Verify specific non-discounted / unsupported edge cases from official docs
    const mistralSmall = getCatalogModelById("mistral-small-latest");
    expect(mistralSmall?.pricing.caching.supported).toBe(false);
    expect(mistralSmall?.pricing.caching.cachedInputPerMillion).toBeNull();

    const deepSeekFlash = getCatalogModelById("deepseek-flash");
    expect(deepSeekFlash?.pricing.batch.supported).toBe(false);
    expect(deepSeekFlash?.pricing.batch.batchInputPerMillion).toBeNull();

    const togetherKimi = getCatalogModelById("moonshotai/Kimi-K3.1-Pro");
    expect(togetherKimi?.pricing.batch.supported).toBe(true);
    expect(togetherKimi?.pricing.batch.discountPercent).toBe(0);
    expect(togetherKimi?.pricing.batch.batchInputPerMillion).toBe(
      togetherKimi?.pricing.inputPerMillion
    );
  });
});
