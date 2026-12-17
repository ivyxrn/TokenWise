import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatUsdOrNull } from "@/lib/format";
import { getModelLabel } from "@/lib/providers";
import { cn } from "@/lib/utils";
import type {
  PortfolioCostSummary,
  WorkloadCostAnalysis,
} from "@/types/cost-engine";

export interface PortfolioComparisonTableProps {
  summary: PortfolioCostSummary;
}

function getPipelineStatusBadge(analysis: WorkloadCostAnalysis): {
  label: string;
  className: string;
} {
  const { combinedPipeline, baselineStatus } = analysis;
  if (combinedPipeline.status === "no_eligible_model") {
    return {
      label: "No eligible model",
      className: "border-red-400/35 bg-red-500/10 text-red-300",
    };
  }
  if (
    baselineStatus === "pricing_unavailable" ||
    combinedPipeline.status === "pricing_unavailable"
  ) {
    return {
      label: "Pricing unavailable",
      className: "border-amber-400/35 bg-amber-500/10 text-amber-200",
    };
  }
  if (combinedPipeline.downgrade.status === "compliance_upgrade") {
    return {
      label: "Compliance upgrade",
      className: "border-red-400/35 bg-red-500/10 text-red-300",
    };
  }
  return {
    label: "Optimized",
    className: "border-emerald-400/35 bg-emerald-500/10 text-emerald-300",
  };
}

export function PortfolioComparisonTable({
  summary,
}: PortfolioComparisonTableProps) {
  const completelyUnpriced = summary.pricedWorkloadCount === 0;
  const partiallyUnpriced =
    summary.pricedWorkloadCount > 0 && summary.unpricedWorkloadCount > 0;

  return (
    <Card className="border-white/[0.09] bg-[#0b111e] ring-0">
      <CardHeader className="border-b border-white/[0.07] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-lg text-slate-100">
              Portfolio cost comparison
            </CardTitle>
            <CardDescription className="mt-1 text-xs text-slate-400">
              Line-by-line baseline vs. sequential pipeline spend. Missing or
              unrunnable values are never coerced to $0.00.
            </CardDescription>
          </div>
          {completelyUnpriced ? (
            <Badge
              variant="outline"
              className="border-amber-400/35 bg-amber-500/10 font-mono text-[11px] text-amber-200"
            >
              Completely unpriced portfolio
            </Badge>
          ) : partiallyUnpriced ? (
            <Badge
              variant="outline"
              className="border-amber-400/35 bg-amber-500/10 font-mono text-[11px] text-amber-200"
            >
              Partial totals ({summary.unpricedWorkloadCount} excluded)
            </Badge>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <div className="overflow-x-auto rounded-xl border border-white/[0.07] bg-[#080d18]/75">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] font-mono text-[11px] tracking-wider text-slate-400 uppercase">
                <th className="px-4 py-3 font-medium">Workload</th>
                <th className="px-4 py-3 font-medium">Current Model</th>
                <th className="px-4 py-3 text-right font-medium">
                  Baseline / mo
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  Optimized / mo
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  Monthly Delta
                </th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-white/[0.06]">
              {summary.workloads.map((item) => {
                const badge = getPipelineStatusBadge(item);
                const savings = item.combinedPipeline.totalMonthlySavingsUsd;
                const isExcludedFromTotals =
                  item.baselineStatus !== "ok" ||
                  item.combinedPipeline.status !== "ok";
                const isCostIncrease = savings !== null && savings < 0;

                return (
                  <tr
                    key={item.workload.id}
                    className="transition-colors hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-slate-100">
                        {item.workload.name}
                      </div>
                      {isExcludedFromTotals ? (
                        <div className="mt-0.5 font-mono text-[11px] text-amber-300/90">
                          Excluded from portfolio totals
                        </div>
                      ) : null}
                    </td>

                    <td className="px-4 py-3.5 align-top font-mono text-xs text-slate-300">
                      {getModelLabel(
                        item.workload.provider,
                        item.workload.model
                      )}
                    </td>

                    <td
                      className={cn(
                        "px-4 py-3.5 text-right align-top font-mono text-xs",
                        item.baselineMonthlyCostUsd === null
                          ? "text-slate-400"
                          : "text-slate-200"
                      )}
                    >
                      {formatUsdOrNull(item.baselineMonthlyCostUsd)}
                    </td>

                    <td
                      className={cn(
                        "px-4 py-3.5 text-right align-top font-mono text-xs",
                        item.combinedPipeline.optimizedMonthlyCostUsd === null
                          ? "text-slate-400"
                          : "text-teal-300"
                      )}
                    >
                      {formatUsdOrNull(
                        item.combinedPipeline.optimizedMonthlyCostUsd
                      )}
                    </td>

                    <td
                      className={cn(
                        "px-4 py-3.5 text-right align-top font-mono text-xs font-medium",
                        savings === null
                          ? "text-slate-400"
                          : isCostIncrease
                            ? "text-red-300"
                            : savings > 0
                              ? "text-emerald-300"
                              : "text-slate-300"
                      )}
                    >
                      {formatUsdOrNull(savings)}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <Badge
                        variant="outline"
                        className={cn("font-mono text-[11px]", badge.className)}
                      >
                        {badge.label}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            <tfoot>
              <tr className="border-t border-white/[0.1] bg-[#0b111e]/90 font-mono text-xs">
                <td className="px-4 py-3.5 font-semibold text-slate-100">
                  Portfolio Totals ({summary.pricedWorkloadCount} priced)
                </td>
                <td className="px-4 py-3.5 text-slate-400">—</td>
                <td
                  className={cn(
                    "px-4 py-3.5 text-right font-semibold",
                    summary.totalBaselineMonthlyCostUsd === null
                      ? "text-slate-400"
                      : "text-slate-100"
                  )}
                >
                  {formatUsdOrNull(summary.totalBaselineMonthlyCostUsd)}
                </td>
                <td
                  className={cn(
                    "px-4 py-3.5 text-right font-semibold",
                    summary.totalOptimizedMonthlyCostUsd === null
                      ? "text-slate-400"
                      : "text-teal-300"
                  )}
                >
                  {formatUsdOrNull(summary.totalOptimizedMonthlyCostUsd)}
                </td>
                <td
                  className={cn(
                    "px-4 py-3.5 text-right font-semibold",
                    summary.totalMonthlySavingsUsd === null
                      ? "text-slate-400"
                      : summary.totalMonthlySavingsUsd < 0
                        ? "text-red-300"
                        : summary.totalMonthlySavingsUsd > 0
                          ? "text-emerald-300"
                          : "text-slate-200"
                  )}
                >
                  {formatUsdOrNull(summary.totalMonthlySavingsUsd)}
                </td>
                <td className="px-4 py-3.5 text-slate-400">
                  {summary.unpricedWorkloadCount > 0
                    ? `${summary.unpricedWorkloadCount} excluded`
                    : "Complete"}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
