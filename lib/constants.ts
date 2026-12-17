export const ROUTES = {
  home: "/",
  workload: "/workload",
  report: (id: string) => `/report/${encodeURIComponent(id)}`,
} as const;

export const SITE_CONFIG = {
  name: "TokenWise",
  tagline: "LLM Cost Optimizer",
  description:
    "Model, compare, and optimize production LLM token costs across providers before your inference bill scales out of control.",
} as const;
