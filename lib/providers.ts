import { MODEL_CATALOG } from "@/lib/model-catalog";
import type { ModelAvailability, ModelTier } from "@/types/model-catalog";

export const PROVIDER_IDS = [
  "openai",
  "anthropic",
  "google-gemini",
  "mistral",
  "deepseek",
  "groq",
  "together-ai",
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

export interface ModelOption {
  id: string;
  label: string;
  family: string;
  tier: ModelTier;
  availability: ModelAvailability;
}

export interface ProviderDefinition {
  id: ProviderId;
  name: string;
  category: "proprietary" | "open-weight-host";
  models: readonly ModelOption[];
}

const PROVIDER_META: Record<
  ProviderId,
  { name: string; category: "proprietary" | "open-weight-host" }
> = {
  openai: { name: "OpenAI", category: "proprietary" },
  anthropic: { name: "Anthropic", category: "proprietary" },
  "google-gemini": { name: "Google Gemini", category: "proprietary" },
  mistral: { name: "Mistral", category: "proprietary" },
  deepseek: { name: "DeepSeek", category: "proprietary" },
  groq: { name: "Groq", category: "open-weight-host" },
  "together-ai": { name: "Together AI", category: "open-weight-host" },
};

/**
 * Provider and model options derived directly from the central verified
 * MODEL_CATALOG so model metadata is never duplicated.
 */
export const PROVIDER_CATALOG: readonly ProviderDefinition[] = PROVIDER_IDS.map(
  (providerId) => {
    const meta = PROVIDER_META[providerId];
    const models: ModelOption[] = MODEL_CATALOG.filter(
      (model) => model.providerId === providerId
    ).map((model) => ({
      id: model.id,
      label: model.displayName,
      family: model.family,
      tier: model.tier,
      availability: model.availability,
    }));

    return {
      id: providerId,
      name: meta.name,
      category: meta.category,
      models,
    };
  }
);

export function getProviderById(
  providerId: string
): ProviderDefinition | undefined {
  return PROVIDER_CATALOG.find((provider) => provider.id === providerId);
}

export function getModelsForProvider(providerId: string): readonly ModelOption[] {
  return getProviderById(providerId)?.models ?? [];
}

export function getDefaultModelForProvider(providerId: string): string {
  const models = getModelsForProvider(providerId);
  return (
    models.find((model) => model.availability === "available")?.id ??
    models[0]?.id ??
    ""
  );
}

export function getModelLabel(providerId: string, modelId: string): string {
  const model = getModelsForProvider(providerId).find((m) => m.id === modelId);
  return model?.label ?? modelId;
}

export function isValidProviderModelPair(
  providerId: string,
  modelId: string
): boolean {
  return getModelsForProvider(providerId).some((model) => model.id === modelId);
}
