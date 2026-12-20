import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeaderWorkloadCta } from "@/components/layout/header-workload-cta";
import { PersistedReportView } from "@/features/report/persisted-report-view";
import { ReportUnavailableView } from "@/features/report/report-unavailable-view";
import { SaveReportPanel } from "@/features/workload/save-report-panel";
import { WorkloadWorkspace } from "@/features/workload/workload-workspace";
import { analyzeWorkloadPortfolio } from "@/lib/cost-engine/analyze-workloads";
import { buildPersistedCostReportV1 } from "@/lib/cost-engine/schemas";
import type { WorkloadConfig } from "@/types/workload";

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (fullPath.endsWith(".ts") || fullPath.endsWith(".tsx")) {
      results.push(fullPath);
    }
  }
  return results;
}

function makeWorkload(
  overrides: Partial<WorkloadConfig> = {}
): WorkloadConfig {
  return {
    id: "w-page-1",
    name: "Ticket Triage Pipeline",
    provider: "openai",
    model: "gpt-4.1",
    requestsPerMonth: 25_000,
    avgInputTokens: 1_200,
    avgOutputTokens: 250,
    taskType: "classification-extraction",
    qualityRequirement: "good-enough",
    repeatedPrefixPercentage: 0,
    batchableRequestsPercentage: 50,
    ...overrides,
  };
}

describe("Milestone D — Historical Report Page, Null Rendering & Client Credential Isolation", () => {
  it("renders a persisted report snapshot with disclosure, KPIs, levers, and warnings", () => {
    const workload = makeWorkload();
    const summary = analyzeWorkloadPortfolio([workload], {
      asOfDate: "2026-12-17",
    });

    const report = buildPersistedCostReportV1({
      id: "33333333-3333-4333-8333-333333333333",
      createdAt: "2026-12-17T14:30:00.000Z",
      workloads: [workload],
      calculationOptions: { asOfDate: "2026-12-17" },
      summary,
    });

    const html = renderToStaticMarkup(<PersistedReportView report={report} />);
    expect(html).toContain("Persisted Snapshot · Schema v1");
    expect(html).toContain("Anyone possessing this private link can view this report");
    expect(html).toContain("2026-12-17");
    expect(html).toContain("Ticket Triage Pipeline");
    expect(html).toContain("Current Monthly Spend");
  });

  it("renders null/unavailable pricing safely without converting null costs to $0", () => {
    const unpricedWorkload = makeWorkload({
      id: "w-unpriced-report",
      name: "Unpriced Enterprise Workload",
      provider: "mistral",
      model: "mistral-enterprise-only",
    });
    const summary = analyzeWorkloadPortfolio([unpricedWorkload], {
      asOfDate: "2026-12-17",
    });

    const report = buildPersistedCostReportV1({
      id: "44444444-4444-4444-8444-444444444444",
      createdAt: "2026-12-17T14:30:00.000Z",
      workloads: [unpricedWorkload],
      calculationOptions: { asOfDate: "2026-12-17" },
      summary,
    });

    const html = renderToStaticMarkup(<PersistedReportView report={report} />);
    expect(html).toContain("Unavailable");
    expect(html).toContain("No workloads have complete pricing");
    expect(html).toContain(">Unavailable<");
    expect(html).toContain("Pricing unavailable");
  });

  it("renders generic non-leaking UI states for invalid, revoked, corrupt, and rate-limited reports", () => {
    const notFoundHtml = renderToStaticMarkup(
      <ReportUnavailableView reason="not_found" />
    );
    expect(notFoundHtml).toContain("Report unavailable or link invalid");
    expect(notFoundHtml).toContain("Report identifiers alone never grant access");

    const corruptHtml = renderToStaticMarkup(
      <ReportUnavailableView reason="corrupt_snapshot" />
    );
    expect(corruptHtml).toContain("Saved report snapshot could not be verified");

    const rateLimitedHtml = renderToStaticMarkup(
      <ReportUnavailableView reason="rate_limited" retryAfterSeconds={42} />
    );
    expect(rateLimitedHtml).toContain("42 seconds");
  });

  it("renders the Save & Generate Report CTA in WorkloadReview results without automatic saving", () => {
    const html = renderToStaticMarkup(
      <SaveReportPanel
        workloads={[makeWorkload()]}
        options={{ routing: { enabled: true, simpleTrafficPercentage: 20 } }}
        fingerprint="fp-1"
      />
    );
    expect(html).toContain("Save &amp; Generate Report");
    expect(html).toContain("Nothing is persisted until you click");
  });

  it("keeps 'Analyse my AI costs' CTA on homepage/reports and avoids unresponsive same-route link on /workload", () => {
    const homeHeaderHtml = renderToStaticMarkup(
      <HeaderWorkloadCta pathnameOverride="/" />
    );
    expect(homeHeaderHtml).toContain('href="/workload"');
    expect(homeHeaderHtml).toContain("Analyse my AI costs");

    const workloadHeaderHtml = renderToStaticMarkup(
      <HeaderWorkloadCta pathnameOverride="/workload" />
    );
    expect(workloadHeaderHtml).toContain('aria-current="page"');
    expect(workloadHeaderHtml).toContain("Workload workspace");
    expect(workloadHeaderHtml).not.toContain('href="/workload"');
    expect(workloadHeaderHtml).not.toContain("Analyse my AI costs");
  });

  it("applies scroll-mt-20 on the manual workload section to clear the sticky header", () => {
    const workspaceHtml = renderToStaticMarkup(<WorkloadWorkspace />);
    expect(workspaceHtml).toContain('id="manual-workload-form"');
    expect(workspaceHtml).toContain("scroll-mt-20");
  });

  it("never exposes SUPABASE_SERVICE_ROLE_KEY or server admin clients in any client module", () => {
    const clientDirs = [
      path.join(process.cwd(), "components"),
      path.join(process.cwd(), "features"),
      path.join(process.cwd(), "app"),
    ];

    for (const dir of clientDirs) {
      for (const filePath of collectSourceFiles(dir)) {
        const content = readFileSync(filePath, "utf8");
        const isClientComponent =
          content.startsWith('"use client"') || content.startsWith("'use client'");

        if (isClientComponent) {
          expect(content).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
          expect(content).not.toContain("supabase-admin");
          expect(content).not.toContain("@/lib/env");
        }
      }
    }
  });
});
