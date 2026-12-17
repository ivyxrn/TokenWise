import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_CALCULATION_OPTIONS_DRAFT,
  buildAnalysisFingerprint,
  parseCalculationOptionsDraft,
  requestWorkloadAnalysis,
} from "@/features/workload/analysis-client";
import { CalculationOptionsPanel } from "@/features/workload/calculation-options-panel";
import { WorkloadReview } from "@/features/workload/workload-review";
import { WorkloadWorkspace } from "@/features/workload/workload-workspace";
import { handleAnalyzeWorkloadPost } from "@/lib/cost-engine/analyze-route-handler";
import { FixedWindowRateLimiter } from "@/lib/ai/rate-limit";
import type { AnalyzeWorkloadResponse } from "@/types/report";
import type { WorkloadConfig } from "@/types/workload";

function makeWorkload(
  overrides: Partial<WorkloadConfig> = {}
): WorkloadConfig {
  return {
    id: "w-c-1",
    name: "Customer Support Bot",
    provider: "openai",
    model: "gpt-4.1",
    requestsPerMonth: 50_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 300,
    taskType: "chat",
    qualityRequirement: "good-enough",
    repeatedPrefixPercentage: 50,
    batchableRequestsPercentage: 20,
    ...overrides,
  };
}

async function runRealServerAnalysis(
  workloads: readonly WorkloadConfig[],
  options: NonNullable<ReturnType<typeof parseCalculationOptionsDraft>["options"]>
): Promise<AnalyzeWorkloadResponse> {
  const req = new Request("http://localhost:3000/api/workload/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workloads, options }),
  });
  const res = await handleAnalyzeWorkloadPost(req, {
    rateLimiter: new FixedWindowRateLimiter(10),
    now: () => new Date("2026-12-17T00:00:00Z"),
  });
  return (await res.json()) as AnalyzeWorkloadResponse;
}

describe("Milestone C — /workload Review Integration & Stale-State Protection", () => {
  it("validates calculation options drafts and omits cacheAssumptions when blank", () => {
    const defaultParsed = parseCalculationOptionsDraft(
      DEFAULT_CALCULATION_OPTIONS_DRAFT
    );
    expect(defaultParsed.valid).toBe(true);
    expect(defaultParsed.options?.cacheAssumptions).toBeUndefined();
    expect(defaultParsed.options?.routing).toEqual({
      enabled: true,
      simpleTrafficPercentage: 20,
    });
    expect(defaultParsed.options?.committedCapacity).toEqual({
      enabled: false,
    });

    const withAssumptions = parseCalculationOptionsDraft({
      routingEnabled: true,
      simpleTrafficPercentage: "30",
      ttlTier: "extended",
      cacheWritesPerMonth: "120",
      storageHoursPerMonth: "720",
      committedCapacityEnabled: true,
      allowPreviewModels: true,
    });
    expect(withAssumptions.valid).toBe(true);
    expect(withAssumptions.options).toEqual({
      allowPreviewModels: true,
      routing: { enabled: true, simpleTrafficPercentage: 30 },
      committedCapacity: { enabled: true },
      cacheAssumptions: {
        ttlTier: "extended",
        cacheWritesPerMonth: 120,
        storageHoursPerMonth: 720,
      },
    });

    const invalidWrites = parseCalculationOptionsDraft({
      ...DEFAULT_CALCULATION_OPTIONS_DRAFT,
      cacheWritesPerMonth: "-10",
    });
    expect(invalidWrites.valid).toBe(false);
    expect(invalidWrites.errors.cacheWritesPerMonth).toBeDefined();

    const invalidRouting = parseCalculationOptionsDraft({
      ...DEFAULT_CALCULATION_OPTIONS_DRAFT,
      simpleTrafficPercentage: "120",
    });
    expect(invalidRouting.valid).toBe(false);
    expect(invalidRouting.errors.simpleTrafficPercentage).toBeDefined();
  });

  it("submits workloads and assumptions to POST /api/workload/analyze and validates response payload", async () => {
    const workload = makeWorkload();
    const parsedOptions = parseCalculationOptionsDraft({
      ...DEFAULT_CALCULATION_OPTIONS_DRAFT,
      routingEnabled: true,
      simpleTrafficPercentage: "25",
      cacheWritesPerMonth: "50",
      ttlTier: "short",
    }).options!;

    const serverPayload = await runRealServerAnalysis([workload], parsedOptions);

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(input).toBe("/api/workload/analyze");
      expect(init?.method).toBe("POST");
      const sent = JSON.parse(String(init?.body)) as {
        workloads: WorkloadConfig[];
        options: typeof parsedOptions;
      };
      expect(sent.workloads).toHaveLength(1);
      expect(sent.options.routing?.simpleTrafficPercentage).toBe(25);
      expect(sent.options.cacheAssumptions?.cacheWritesPerMonth).toBe(50);

      return new Response(JSON.stringify(serverPayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const result = await requestWorkloadAnalysis({
      workloads: [workload],
      options: parsedOptions,
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.summary.totalBaselineMonthlyCostUsd).toBeCloseTo(
        220.0,
        6
      );
    }
  });

  it("handles rate limits, network errors, server errors, and malformed responses cleanly", async () => {
    const workload = makeWorkload();
    const opts = parseCalculationOptionsDraft(
      DEFAULT_CALCULATION_OPTIONS_DRAFT
    ).options!;

    const rateLimited = await requestWorkloadAnalysis({
      workloads: [workload],
      options: opts,
      fetchFn: (async () =>
        new Response(
          JSON.stringify({
            error: { code: "RATE_LIMITED", message: "Too many requests." },
          }),
          { status: 429 }
        )) as unknown as typeof fetch,
    });
    expect(rateLimited).toEqual({
      ok: false,
      code: "RATE_LIMITED",
      message: "Too many requests.",
    });

    const serverFailed = await requestWorkloadAnalysis({
      workloads: [workload],
      options: opts,
      fetchFn: (async () =>
        new Response(
          JSON.stringify({
            error: { code: "ANALYSIS_FAILED", message: "Analysis error." },
          }),
          { status: 500 }
        )) as unknown as typeof fetch,
    });
    expect(serverFailed).toEqual({
      ok: false,
      code: "SERVER_ERROR",
      message: "Analysis error.",
    });

    const networkFailed = await requestWorkloadAnalysis({
      workloads: [workload],
      options: opts,
      fetchFn: (async () => {
        throw new Error("ECONNREFUSED");
      }) as unknown as typeof fetch,
    });
    expect(networkFailed.ok).toBe(false);
    if (!networkFailed.ok) {
      expect(networkFailed.code).toBe("NETWORK_ERROR");
    }

    const malformedPayload = await requestWorkloadAnalysis({
      workloads: [workload],
      options: opts,
      fetchFn: (async () =>
        new Response(JSON.stringify({ summary: { bad: true } }), {
          status: 200,
        })) as unknown as typeof fetch,
    });
    expect(malformedPayload.ok).toBe(false);
    if (!malformedPayload.ok) {
      expect(malformedPayload.code).toBe("INVALID_RESPONSE");
    }
  });

  it("renders fresh analysis results cleanly and hides stale results when workloads or options change", async () => {
    const workload = makeWorkload();
    const initialOptions = parseCalculationOptionsDraft(
      DEFAULT_CALCULATION_OPTIONS_DRAFT
    ).options!;
    const response = await runRealServerAnalysis([workload], initialOptions);
    const fingerprint = buildAnalysisFingerprint([workload], initialOptions);

    // 1. Fresh state displays connected KPIs, chart, levers, table, warnings, and cards
    const freshHtml = renderToStaticMarkup(
      <WorkloadReview
        workloads={[workload]}
        optionsDraft={DEFAULT_CALCULATION_OPTIONS_DRAFT}
        analysisState={{ response, fingerprint }}
        onChangeOptions={() => {}}
        onAnalysisComplete={() => {}}
        onBackToEdit={() => {}}
      />
    );
    expect(freshHtml).toContain("Re-run cost analysis");
    expect(freshHtml).toContain("Current Monthly Spend");
    expect(freshHtml).toContain("$220.00");
    expect(freshHtml).toContain("Savings breakdown by optimization lever");
    expect(freshHtml).toContain("Portfolio cost comparison");
    expect(freshHtml).toContain("Top 3 eligible model recommendations");
    expect(freshHtml).not.toContain("results are hidden");
    // Shows manual Save & Generate Report CTA without auto-saving or fabricating saved report IDs
    expect(freshHtml).toContain("Save &amp; Generate Report");
    expect(freshHtml).toContain("Nothing is persisted until you click");
    expect(freshHtml).not.toContain("Open saved report");

    // 2. Editing a workload invalidates the fingerprint and hides stale numbers
    const editedWorkload = makeWorkload({ requestsPerMonth: 90_000 });
    const staleAfterWorkloadEditHtml = renderToStaticMarkup(
      <WorkloadReview
        workloads={[editedWorkload]}
        optionsDraft={DEFAULT_CALCULATION_OPTIONS_DRAFT}
        analysisState={{ response, fingerprint }}
        onChangeOptions={() => {}}
        onAnalysisComplete={() => {}}
        onBackToEdit={() => {}}
      />
    );
    expect(staleAfterWorkloadEditHtml).toContain("changed since your previous run");
    expect(staleAfterWorkloadEditHtml).not.toContain("Current Monthly Spend");

    // 3. Changing calculation options also marks prior analysis stale and hides old KPIs
    const staleAfterOptionChangeHtml = renderToStaticMarkup(
      <WorkloadReview
        workloads={[workload]}
        optionsDraft={{
          ...DEFAULT_CALCULATION_OPTIONS_DRAFT,
          committedCapacityEnabled: true,
        }}
        analysisState={{ response, fingerprint }}
        onChangeOptions={() => {}}
        onAnalysisComplete={() => {}}
        onBackToEdit={() => {}}
      />
    );
    expect(staleAfterOptionChangeHtml).toContain("changed since your previous run");
    expect(staleAfterOptionChangeHtml).not.toContain("Current Monthly Spend");
  });

  it("renders null-safe results inside WorkloadReview for unpriced and no_eligible_model workloads", async () => {
    const deprecatedWorkload = makeWorkload({
      id: "w-dep",
      name: "Nightly Legacy",
      provider: "google-gemini",
      model: "gemini-2.5-pro",
    });
    const opts = parseCalculationOptionsDraft(
      DEFAULT_CALCULATION_OPTIONS_DRAFT
    ).options!;
    const response = await runRealServerAnalysis([deprecatedWorkload], opts);
    const fingerprint = buildAnalysisFingerprint([deprecatedWorkload], opts);

    const html = renderToStaticMarkup(
      <WorkloadReview
        workloads={[deprecatedWorkload]}
        optionsDraft={DEFAULT_CALCULATION_OPTIONS_DRAFT}
        analysisState={{ response, fingerprint }}
        onChangeOptions={() => {}}
        onAnalysisComplete={() => {}}
        onBackToEdit={() => {}}
      />
    );

    expect(html).toContain("Unavailable");
    expect(html).toContain("Pricing unavailable");
    expect(html).toContain("Completely unpriced portfolio");
  });

  it("preserves existing manual and AI intake workspace rendering alongside CalculationOptionsPanel", () => {
    const workspaceHtml = renderToStaticMarkup(<WorkloadWorkspace />);
    expect(workspaceHtml).toContain("Configure your AI workloads");
    expect(workspaceHtml).toContain("Describe your AI workload");
    expect(workspaceHtml).toContain("Analyse with Gemini");
    expect(workspaceHtml).toContain("Option B");
    expect(workspaceHtml).toContain("Review workloads");

    const optionsHtml = renderToStaticMarkup(
      <CalculationOptionsPanel
        draft={DEFAULT_CALCULATION_OPTIONS_DRAFT}
        errors={{}}
        workloads={[makeWorkload()]}
        onChange={() => {}}
      />
    );
    expect(optionsHtml).toContain("default: 20% simple / 80% complex");
    expect(optionsHtml).toContain("Assumed flat 20% discount");
  });
});
