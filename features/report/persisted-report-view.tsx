import Link from "next/link";
import {
  Calendar,
  FileCheck2,
  LockKeyhole,
  PlusCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { AssumptionsWarningsPanel } from "@/features/report/assumptions-warnings-panel";
import { CostComparisonChart } from "@/features/report/cost-comparison-chart";
import { LeverBreakdownCard } from "@/features/report/lever-breakdown-card";
import { PortfolioComparisonTable } from "@/features/report/portfolio-comparison-table";
import { PortfolioKpiCards } from "@/features/report/portfolio-kpi-cards";
import { TopCandidatesPanel } from "@/features/report/top-candidates-panel";
import { WorkloadAnalysisCard } from "@/features/report/workload-analysis-card";
import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { PersistedCostReportV1 } from "@/types/report";

export interface PersistedReportViewProps {
  report: PersistedCostReportV1;
}

function formatUtcTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return isoTimestamp;
  }
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export function PersistedReportView({ report }: PersistedReportViewProps) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="space-y-8">
        {/* Report Header */}
        <div className="flex flex-col gap-5 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="h-7 gap-1.5 border-teal-400/30 bg-teal-500/10 px-3 font-mono text-xs text-teal-300"
              >
                <FileCheck2 className="size-3.5" />
                Persisted Snapshot · Schema v{report.schemaVersion}
              </Badge>
              <Badge
                variant="outline"
                className="h-7 gap-1.5 border-white/15 bg-[#080d18] px-3 font-mono text-xs text-slate-300"
              >
                <Calendar className="size-3 text-teal-400" />
                Effective {report.asOfDate}
              </Badge>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
              TokenWise Cost Optimization Report
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-slate-400">
              <span>Report ID: {report.id}</span>
              <span>Created: {formatUtcTimestamp(report.createdAt)}</span>
              <span>Catalogue Verified: {report.catalogVerifiedDate}</span>
              <span>Engine v{report.metadata.calculationEngineVersion}</span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Link
              href={ROUTES.workload}
              className={cn(
                buttonVariants(),
                "h-10 gap-2 rounded-lg bg-teal-500 px-4 text-sm font-semibold text-slate-950 hover:bg-teal-400"
              )}
            >
              <PlusCircle className="size-4" />
              Run new analysis
            </Link>
          </div>
        </div>

        {/* Guest Bearer Sharing & Snapshot Immutability Disclosure */}
        <div className="flex items-start gap-3 rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-4 text-xs leading-relaxed text-amber-100">
          <LockKeyhole className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <div className="space-y-1">
            <p className="font-medium text-amber-200">
              Private Guest Link · Immutable Historical Snapshot
            </p>
            <p className="text-slate-300">
              Anyone possessing this private link can view this report without
              signing in. All monthly spend figures, model candidates, and
              savings estimates are permanently locked to the original{" "}
              <span className="font-mono text-slate-100">{report.asOfDate}</span>{" "}
              pricing snapshot and are never recalculated when opened later.
            </p>
          </div>
        </div>

        {/* Milestone B Shared Presentation Components */}
        <PortfolioKpiCards
          summary={report.summary}
          catalogVerifiedDate={report.catalogVerifiedDate}
        />

        <div className="grid gap-6 xl:grid-cols-12">
          <div className="xl:col-span-6">
            <CostComparisonChart summary={report.summary} />
          </div>
          <div className="xl:col-span-6">
            <LeverBreakdownCard summary={report.summary} />
          </div>
        </div>

        <PortfolioComparisonTable summary={report.summary} />

        <AssumptionsWarningsPanel
          summary={report.summary}
          catalogVerifiedDate={report.catalogVerifiedDate}
        />

        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-xs tracking-wider text-slate-300 uppercase">
              Per-Workload Analysis &amp; Top Candidates (
              {report.summary.workloads.length})
            </h2>
          </div>

          {report.summary.workloads.map((analysis, index) => (
            <div
              key={analysis.workload.id}
              className="grid items-start gap-5 lg:grid-cols-12"
            >
              <div className="lg:col-span-7">
                <WorkloadAnalysisCard analysis={analysis} index={index} />
              </div>
              <div className="lg:col-span-5">
                <TopCandidatesPanel analysis={analysis} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
