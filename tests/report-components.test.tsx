import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AssumptionsWarningsPanel } from "@/features/report/assumptions-warnings-panel";
import {
  CostComparisonChart,
  buildCostComparisonChartData,
} from "@/features/report/cost-comparison-chart";
import { LeverBreakdownCard } from "@/features/report/lever-breakdown-card";
import { PortfolioComparisonTable } from "@/features/report/portfolio-comparison-table";
import { PortfolioKpiCards } from "@/features/report/portfolio-kpi-cards";
import { TopCandidatesPanel } from "@/features/report/top-candidates-panel";
import { WorkloadAnalysisCard } from "@/features/report/workload-analysis-card";
import { analyzeWorkloadPortfolio } from "@/lib/cost-engine/analyze-workloads";
import { getCatalogModelById } from "@/lib/model-catalog";
import type { WorkloadConfig } from "@/types/workload";

function makeWorkload(
  overrides: Partial<WorkloadConfig> = {}
): WorkloadConfig {
  return {
    id: "w-ui-1",
    name: "Customer Support Bot",
    provider: "openai",
    model: "gpt-4.1",
    requestsPerMonth: 50_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 300,
    taskType: "chat",
    qualityRequirement: "good-enough",
    repeatedPrefixPercentage: 0,
    batchableRequestsPercentage: 0,
    ...overrides,
  };
}

describe("Milestone B — Shared Results & Chart Presentation Components", () => {
  it("renders normal priced portfolio across KPI cards, lever breakdown, table, workload card, and top 3 candidates", () => {
    const summary = analyzeWorkloadPortfolio(
      [
        makeWorkload({
          id: "w-support",
          name: "Support Assistant",
          provider: "openai",
          model: "gpt-6.3-astra",
          requestsPerMonth: 50_000,
          avgInputTokens: 2_000,
          avgOutputTokens: 500,
          repeatedPrefixPercentage: 50,
          batchableRequestsPercentage: 40,
        }),
      ],
      {
        asOfDate: "2026-12-17",
        cacheAssumptions: { ttlTier: "short", cacheWritesPerMonth: 100 },
        committedCapacity: { enabled: true },
      }
    );

    const kpiHtml = renderToStaticMarkup(
      <PortfolioKpiCards summary={summary} catalogVerifiedDate="2026-12-17" />
    );
    expect(kpiHtml).toContain("Current Monthly Spend");
    expect(kpiHtml).toContain("$1,800.00");
    expect(kpiHtml).toContain("Monthly Savings");
    expect(kpiHtml).toContain("Annual Savings (12 mo)");
    expect(kpiHtml).toContain("Effective pricing: 2026-12-17");

    const leverHtml = renderToStaticMarkup(
      <LeverBreakdownCard summary={summary} />
    );
    expect(leverHtml).toContain("Model Downgrade / Selection");
    expect(leverHtml).toContain("Model Routing Split");
    expect(leverHtml).toContain("Prompt Caching");
    expect(leverHtml).toContain("Batch Processing");
    expect(leverHtml).toContain("Committed Capacity");
    // Confirms standalone levers are explicitly kept separate and non-additive
    expect(leverHtml).toContain("non-additive");
    expect(leverHtml).toContain("never added into the sequential pipeline total");

    const tableHtml = renderToStaticMarkup(
      <PortfolioComparisonTable summary={summary} />
    );
    expect(tableHtml).toContain("Support Assistant");
    expect(tableHtml).toContain("$1,800.00");

    const analysis = summary.workloads[0];
    const cardHtml = renderToStaticMarkup(
      <WorkloadAnalysisCard analysis={analysis} index={0} />
    );
    expect(cardHtml).toContain("Support Assistant");
    expect(cardHtml).toContain("Optimized model");
    expect(cardHtml).toContain("Routing Split");
    expect(cardHtml).toContain("80%");
    expect(cardHtml).toContain("20%");

    const topHtml = renderToStaticMarkup(
      <TopCandidatesPanel analysis={analysis} />
    );
    const rankMatches = topHtml.match(/#(?:1|2|3)<\/span>/g) ?? [];
    expect(rankMatches.length).toBeLessThanOrEqual(3);
    expect(rankMatches.length).toBeGreaterThan(0);

    const warningsHtml = renderToStaticMarkup(
      <AssumptionsWarningsPanel
        summary={summary}
        catalogVerifiedDate="2026-12-17"
      />
    );
    expect(warningsHtml).toContain("Effective 2026-12-17");
    expect(warningsHtml).toContain("simple / 80% complex");
    expect(warningsHtml).toContain("20% committed-capacity");
  });

  it("renders partial null baseline/optimized workloads without coercing null to $0.00", () => {
    const summary = analyzeWorkloadPortfolio(
      [
        makeWorkload({
          id: "w-priced",
          name: "Priced Chat",
          provider: "openai",
          model: "gpt-4.1",
        }),
        makeWorkload({
          id: "w-unpriced",
          name: "Legacy Gemini",
          provider: "google-gemini",
          model: "gemini-2.5-pro",
        }),
      ],
      { asOfDate: "2026-12-17" }
    );

    const tableHtml = renderToStaticMarkup(
      <PortfolioComparisonTable summary={summary} />
    );
    expect(tableHtml).toContain("Legacy Gemini");
    expect(tableHtml).toContain("Unavailable");
    expect(tableHtml).toContain("Partial totals (1 excluded)");
    expect(tableHtml).toContain("Pricing unavailable");

    const unpricedCardHtml = renderToStaticMarkup(
      <WorkloadAnalysisCard analysis={summary.workloads[1]} index={1} />
    );
    expect(unpricedCardHtml).toContain("Pricing unavailable");
    expect(unpricedCardHtml).toContain("Unavailable");
  });

  it("renders completely unpriced portfolios with Unavailable KPIs, levers, table totals, and empty chart state", () => {
    const summary = analyzeWorkloadPortfolio(
      [
        makeWorkload({
          id: "w-legacy-only",
          name: "Retired Haiku",
          provider: "anthropic",
          model: "claude-3-5-haiku",
        }),
      ],
      {
        asOfDate: "2026-12-17",
        catalog: [getCatalogModelById("claude-3-5-haiku")!],
      }
    );

    const kpiHtml = renderToStaticMarkup(
      <PortfolioKpiCards summary={summary} />
    );
    expect(kpiHtml).toContain("Unavailable");
    expect(kpiHtml).toContain("Savings unavailable");
    expect(kpiHtml).toContain("Unavailable without monthly delta");
    expect(kpiHtml).not.toContain("$0.00");

    const leverHtml = renderToStaticMarkup(
      <LeverBreakdownCard summary={summary} />
    );
    expect(leverHtml).toContain("Unavailable");
    expect(leverHtml).not.toContain("$0.00");

    const tableHtml = renderToStaticMarkup(
      <PortfolioComparisonTable summary={summary} />
    );
    expect(tableHtml).toContain("Completely unpriced portfolio");

    const chartData = buildCostComparisonChartData(summary);
    expect(chartData.hasAnyPlottableBar).toBe(false);
    expect(chartData.points[0].baselineUsd).toBeNull();
    expect(chartData.points[0].optimizedUsd).toBeNull();

    const chartHtml = renderToStaticMarkup(
      <CostComparisonChart summary={summary} />
    );
    expect(chartHtml).toContain("No plottable cost bars available");
  });

  it("renders no_eligible_model context overflow without implying success", () => {
    const summary = analyzeWorkloadPortfolio(
      [
        makeWorkload({
          id: "w-overflow",
          name: "Huge Prompt",
          provider: "openai",
          model: "gpt-4o",
          requestsPerMonth: 1_000,
          avgInputTokens: 200_000,
          avgOutputTokens: 10_000,
        }),
      ],
      {
        asOfDate: "2026-12-17",
        catalog: [getCatalogModelById("gpt-4o")!],
      }
    );

    const cardHtml = renderToStaticMarkup(
      <WorkloadAnalysisCard analysis={summary.workloads[0]} index={0} />
    );
    expect(cardHtml).toContain("No eligible model");
    expect(cardHtml).toContain("No valid recommendation");
    expect(cardHtml).toContain("$600.00");

    const topHtml = renderToStaticMarkup(
      <TopCandidatesPanel analysis={summary.workloads[0]} />
    );
    expect(topHtml).toContain("No eligible candidates found");

    const tableHtml = renderToStaticMarkup(
      <PortfolioComparisonTable summary={summary} />
    );
    expect(tableHtml).toContain("No eligible model");
    expect(tableHtml).toContain("Unavailable");

    const chartData = buildCostComparisonChartData(summary);
    expect(chartData.hasAnyPlottableBar).toBe(true);
    expect(chartData.points[0].baselineUsd).toBeCloseTo(600.0, 6);
    expect(chartData.points[0].optimizedUsd).toBeNull();
    expect(chartData.missingCount).toBe(1);

    const chartHtml = renderToStaticMarkup(
      <CostComparisonChart summary={summary} />
    );
    expect(chartHtml).toContain("1 with unavailable series");
    expect(chartHtml).toContain("omitted bars indicate unavailable pricing, not $0.00");
  });

  it("renders compliance_upgrade negative savings distinctly as a cost increase", () => {
    const summary = analyzeWorkloadPortfolio(
      [
        makeWorkload({
          id: "w-frontier-upgrade",
          name: "Frontier Guardrail Workload",
          provider: "openai",
          model: "gpt-6-luna",
          requestsPerMonth: 10_000,
          avgInputTokens: 1_000,
          avgOutputTokens: 1_000,
          qualityRequirement: "must-stay-frontier",
        }),
      ],
      {
        asOfDate: "2026-12-17",
        catalog: [
          getCatalogModelById("gpt-6-luna")!,
          getCatalogModelById("mistral-large-latest")!,
        ],
      }
    );

    const kpiHtml = renderToStaticMarkup(
      <PortfolioKpiCards summary={summary} />
    );
    expect(kpiHtml).toContain("Monthly Cost Increase");
    expect(kpiHtml).toContain("Annual Cost Increase");
    expect(kpiHtml).toContain("-$22.00");
    expect(kpiHtml).toContain("-$264.00");

    const leverHtml = renderToStaticMarkup(
      <LeverBreakdownCard summary={summary} />
    );
    expect(leverHtml).toContain("Cost increase");
    expect(leverHtml).toContain("-$22.00");

    const cardHtml = renderToStaticMarkup(
      <WorkloadAnalysisCard analysis={summary.workloads[0]} index={0} />
    );
    expect(cardHtml).toContain("Compliance upgrade");
  });

  it("visibly surfaces incomplete caching assumptions and preview candidate warnings", () => {
    const summary = analyzeWorkloadPortfolio(
      [
        makeWorkload({
          id: "w-explicit-incomplete",
          name: "Uncached Explicit Prompt",
          provider: "openai",
          model: "gpt-6.3-astra",
          requestsPerMonth: 10_000,
          avgInputTokens: 2_000,
          avgOutputTokens: 500,
          taskType: "classification-extraction",
          qualityRequirement: "cheapest-that-works",
          repeatedPrefixPercentage: 60,
        }),
      ],
      {
        asOfDate: "2026-12-17",
        allowPreviewModels: true,
        // Use a tiny catalog ensuring preview model qwen/qwen3.8-27b appears in top 3
        catalog: [
          getCatalogModelById("gpt-6.3-astra")!,
          getCatalogModelById("qwen/qwen3.8-27b")!,
          getCatalogModelById("gpt-6.2-sol")!,
        ],
      }
    );

    const topHtml = renderToStaticMarkup(
      <TopCandidatesPanel analysis={summary.workloads[0]} />
    );
    expect(topHtml).toContain("Preview Model Warning");
    expect(topHtml).toContain("Qwen 3.8 27B (Groq)");

    const warningsHtml = renderToStaticMarkup(
      <AssumptionsWarningsPanel summary={summary} />
    );
    expect(warningsHtml).toContain("Incomplete Caching Assumptions");
    expect(warningsHtml).toContain("cacheWritesPerMonth");
    expect(warningsHtml).toContain("Preview Model Candidates Active");
  });
});
