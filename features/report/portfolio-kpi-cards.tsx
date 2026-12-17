import {
  AlertTriangle,
  ArrowDownRight,
  Calendar,
  DollarSign,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatPercentOrNull, formatUsdOrNull } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PortfolioCostSummary } from "@/types/cost-engine";

export interface PortfolioKpiCardsProps {
  summary: PortfolioCostSummary;
  catalogVerifiedDate?: string;
}

export function PortfolioKpiCards({
  summary,
  catalogVerifiedDate,
}: PortfolioKpiCardsProps) {
  const {
    totalBaselineMonthlyCostUsd,
    totalOptimizedMonthlyCostUsd,
    totalMonthlySavingsUsd,
    totalSavingsPercentage,
    pricedWorkloadCount,
    unpricedWorkloadCount,
  } = summary;

  const totalWorkloads = pricedWorkloadCount + unpricedWorkloadCount;
  const annualSavingsUsd =
    totalMonthlySavingsUsd !== null ? totalMonthlySavingsUsd * 12 : null;

  const isSavingsUnavailable = totalMonthlySavingsUsd === null;
  const isCostIncrease =
    totalMonthlySavingsUsd !== null && totalMonthlySavingsUsd < 0;
  const isPositiveSavings =
    totalMonthlySavingsUsd !== null && totalMonthlySavingsUsd > 0;

  const savingsCardTone = isSavingsUnavailable
    ? "border-white/[0.08] bg-[#0b111e]"
    : isCostIncrease
      ? "border-red-500/35 bg-red-500/[0.06]"
      : isPositiveSavings
        ? "border-emerald-500/30 bg-emerald-500/[0.06]"
        : "border-white/[0.08] bg-[#0b111e]";

  const savingsTextTone = isSavingsUnavailable
    ? "text-slate-400"
    : isCostIncrease
      ? "text-red-300"
      : isPositiveSavings
        ? "text-emerald-300"
        : "text-slate-200";

  const coverageLabel =
    pricedWorkloadCount === 0
      ? "No workloads have complete pricing"
      : unpricedWorkloadCount > 0
        ? `${pricedWorkloadCount} of ${totalWorkloads} workloads priced (${unpricedWorkloadCount} excluded)`
        : `Across ${pricedWorkloadCount} ${pricedWorkloadCount === 1 ? "workload" : "workloads"}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-xs tracking-wider text-slate-400 uppercase">
          Portfolio Cost Overview
        </span>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
          <span>Effective pricing: {summary.asOfDate}</span>
          {catalogVerifiedDate ? (
            <span className="text-slate-500">
              · Verified {catalogVerifiedDate}
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-white/[0.08] bg-[#0b111e] ring-0">
          <CardHeader className="space-y-1.5 pb-1">
            <CardDescription className="flex items-center justify-between font-mono text-xs text-slate-400 uppercase">
              <span>Current Monthly Spend</span>
              <DollarSign className="size-3.5 text-slate-400" />
            </CardDescription>
            <CardTitle
              className={cn(
                "font-mono text-2xl",
                totalBaselineMonthlyCostUsd === null
                  ? "text-slate-400"
                  : "text-slate-50"
              )}
            >
              {formatUsdOrNull(totalBaselineMonthlyCostUsd)}
            </CardTitle>
            <p className="text-xs text-slate-400">{coverageLabel}</p>
          </CardHeader>
        </Card>

        <Card className="border-white/[0.08] bg-[#0b111e] ring-0">
          <CardHeader className="space-y-1.5 pb-1">
            <CardDescription className="flex items-center justify-between font-mono text-xs text-slate-400 uppercase">
              <span>Optimized Monthly Spend</span>
              <DollarSign className="size-3.5 text-teal-400" />
            </CardDescription>
            <CardTitle
              className={cn(
                "font-mono text-2xl",
                totalOptimizedMonthlyCostUsd === null
                  ? "text-slate-400"
                  : "text-teal-300"
              )}
            >
              {formatUsdOrNull(totalOptimizedMonthlyCostUsd)}
            </CardTitle>
            <p className="text-xs text-slate-400">
              {totalOptimizedMonthlyCostUsd === null
                ? "Requires priced baseline and eligible model"
                : "Sequential pipeline total"}
            </p>
          </CardHeader>
        </Card>

        <Card className={cn("ring-0", savingsCardTone)}>
          <CardHeader className="space-y-1.5 pb-1">
            <CardDescription className="flex items-center justify-between font-mono text-xs text-slate-300 uppercase">
              <span>
                {isCostIncrease ? "Monthly Cost Increase" : "Monthly Savings"}
              </span>
              {isCostIncrease ? (
                <TrendingUp className="size-3.5 text-red-300" />
              ) : isPositiveSavings ? (
                <ArrowDownRight className="size-3.5 text-emerald-300" />
              ) : (
                <AlertTriangle className="size-3.5 text-slate-400" />
              )}
            </CardDescription>
            <CardTitle className={cn("font-mono text-2xl", savingsTextTone)}>
              {formatUsdOrNull(totalMonthlySavingsUsd)}
            </CardTitle>
            <div className="flex items-center gap-2">
              {totalSavingsPercentage !== null ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "font-mono text-[11px]",
                    isCostIncrease
                      ? "border-red-400/35 bg-red-500/15 text-red-200"
                      : isPositiveSavings
                        ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                        : "border-white/15 bg-white/[0.04] text-slate-300"
                  )}
                >
                  {isCostIncrease
                    ? `Compliance delta ${formatPercentOrNull(totalSavingsPercentage)}`
                    : `${formatPercentOrNull(totalSavingsPercentage)} reduction`}
                </Badge>
              ) : (
                <span className="text-xs text-slate-400">
                  Savings unavailable
                </span>
              )}
            </div>
          </CardHeader>
        </Card>

        <Card className={cn("ring-0", savingsCardTone)}>
          <CardHeader className="space-y-1.5 pb-1">
            <CardDescription className="flex items-center justify-between font-mono text-xs text-slate-300 uppercase">
              <span>
                {isCostIncrease
                  ? "Annual Cost Increase"
                  : "Annual Savings (12 mo)"}
              </span>
              <Calendar
                className={cn(
                  "size-3.5",
                  isCostIncrease
                    ? "text-red-300"
                    : isPositiveSavings
                      ? "text-emerald-300"
                      : "text-slate-400"
                )}
              />
            </CardDescription>
            <CardTitle className={cn("font-mono text-2xl", savingsTextTone)}>
              {formatUsdOrNull(annualSavingsUsd)}
            </CardTitle>
            <p className="text-xs text-slate-400">
              {annualSavingsUsd === null
                ? "Unavailable without monthly delta"
                : "Projected from steady monthly volume"}
            </p>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
