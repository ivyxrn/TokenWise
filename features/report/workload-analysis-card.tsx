import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Info,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getQualityRequirementLabel,
  getTaskTypeLabel,
} from "@/features/workload/schemas";
import { formatUsdOrNull } from "@/lib/format";
import { getModelLabel, getProviderById } from "@/lib/providers";
import { cn } from "@/lib/utils";
import type {
  ModelDowngradeResult,
  WorkloadCostAnalysis,
} from "@/types/cost-engine";

export interface WorkloadAnalysisCardProps {
  analysis: WorkloadCostAnalysis;
  index?: number;
}

const DOWNGRADE_STATUS_META: Record<
  ModelDowngradeResult["status"],
  { label: string; badgeClass: string }
> = {
  applied: {
    label: "Optimized model",
    badgeClass: "border-emerald-400/35 bg-emerald-500/10 text-emerald-300",
  },
  compliance_upgrade: {
    label: "Compliance upgrade",
    badgeClass: "border-red-400/35 bg-red-500/10 text-red-300",
  },
  already_optimal: {
    label: "Already optimal",
    badgeClass: "border-teal-400/30 bg-teal-500/10 text-teal-300",
  },
  no_eligible_model: {
    label: "No eligible model",
    badgeClass: "border-red-400/40 bg-red-500/15 text-red-200",
  },
  pricing_unavailable: {
    label: "Pricing unavailable",
    badgeClass: "border-amber-400/35 bg-amber-500/10 text-amber-200",
  },
};

export function WorkloadAnalysisCard({
  analysis,
  index = 0,
}: WorkloadAnalysisCardProps) {
  const { workload, combinedPipeline, baselineMonthlyCostUsd, explanations } =
    analysis;
  const { downgrade, routing } = combinedPipeline;
  const statusMeta = DOWNGRADE_STATUS_META[downgrade.status];

  const originalProviderName =
    getProviderById(workload.provider)?.name ?? workload.provider;
  const originalModelLabel = getModelLabel(workload.provider, workload.model);

  const recommendedLabel =
    downgrade.recommendedModelDisplayName ?? downgrade.recommendedModelId;
  const savings = combinedPipeline.totalMonthlySavingsUsd;
  const isCostIncrease = savings !== null && savings < 0;

  return (
    <Card className="border-white/[0.09] bg-[#0b111e] ring-0">
      <CardHeader className="border-b border-white/[0.07] pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="font-mono text-xs text-teal-400">
              WORKLOAD #{String(index + 1).padStart(2, "0")}
            </span>
            <CardTitle className="text-lg text-slate-100">
              {workload.name}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-slate-400">
              <span>{getTaskTypeLabel(workload.taskType)}</span>
              <span className="text-slate-600">·</span>
              <span>
                {getQualityRequirementLabel(workload.qualityRequirement)}
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-mono text-slate-300">
                {workload.requestsPerMonth.toLocaleString()} req/mo
              </span>
            </div>
          </div>

          <Badge
            variant="outline"
            className={cn("font-mono text-xs", statusMeta.badgeClass)}
          >
            {statusMeta.label}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {/* Original vs Recommended Model Row */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.07] bg-[#080d18]/80 p-3.5">
            <p className="font-mono text-[11px] text-slate-400 uppercase">
              Original Model
            </p>
            <p className="mt-1 font-mono text-sm font-medium text-slate-100">
              {originalModelLabel}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              {originalProviderName} · Baseline:{" "}
              <span className="font-mono text-slate-200">
                {formatUsdOrNull(baselineMonthlyCostUsd)}
              </span>
            </p>
          </div>

          <div
            className={cn(
              "rounded-xl border p-3.5",
              downgrade.status === "no_eligible_model"
                ? "border-red-500/35 bg-red-500/[0.06]"
                : downgrade.status === "compliance_upgrade"
                  ? "border-red-500/30 bg-red-500/[0.05]"
                  : "border-white/[0.07] bg-[#080d18]/80"
            )}
          >
            <p className="font-mono text-[11px] text-slate-400 uppercase">
              Recommended Model
            </p>
            {downgrade.status === "no_eligible_model" || !recommendedLabel ? (
              <div className="mt-1 space-y-1">
                <p className="inline-flex items-center gap-1.5 font-mono text-sm font-medium text-red-200">
                  <AlertCircle className="size-4 text-red-300" />
                  No valid recommendation
                </p>
                <p className="text-xs text-red-200/85">
                  {downgrade.explanation}
                </p>
              </div>
            ) : (
              <>
                <p className="mt-1 flex items-center gap-1.5 font-mono text-sm font-medium text-teal-200">
                  <ArrowRight className="size-3.5 text-teal-400" />
                  {recommendedLabel}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Optimized:{" "}
                  <span className="font-mono text-teal-300">
                    {formatUsdOrNull(combinedPipeline.optimizedMonthlyCostUsd)}
                  </span>{" "}
                  · Delta:{" "}
                  <span
                    className={cn(
                      "font-mono",
                      savings === null
                        ? "text-slate-400"
                        : isCostIncrease
                          ? "text-red-300"
                          : "text-emerald-300"
                    )}
                  >
                    {formatUsdOrNull(savings)}
                  </span>
                </p>
              </>
            )}
          </div>
        </div>

        {/* Preview warning when recommended model is in preview */}
        {downgrade.isPreviewRecommendation && downgrade.previewWarning ? (
          <div
            role="note"
            className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
            <span>{downgrade.previewWarning}</span>
          </div>
        ) : null}

        {/* Routing split recommendation when active */}
        {routing.status === "applied" && routing.simpleModelId ? (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-teal-400/25 bg-teal-500/[0.06] px-4 py-3 text-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-teal-300 uppercase">
                <GitBranch className="size-3.5" />
                Routing Split ({routing.split.complexPercentage}% /{" "}
                {routing.split.simplePercentage}%)
              </div>
              <p className="text-slate-200">
                Primary{" "}
                <span className="font-mono text-teal-200">
                  {routing.complexModelId}
                </span>{" "}
                ({routing.split.complexPercentage}%) + Simple tier{" "}
                <span className="font-mono text-emerald-200">
                  {routing.simpleModelId}
                </span>{" "}
                ({routing.split.simplePercentage}%)
              </p>
              <p className="text-slate-400">{routing.split.disclosure}</p>
            </div>
            <span className="font-mono text-sm font-semibold text-emerald-300">
              {formatUsdOrNull(routing.savingsUsd)}
            </span>
          </div>
        ) : null}

        {/* Calculation explanations */}
        {explanations.length > 0 ? (
          <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-[#080d18]/60 p-3.5">
            <p className="font-mono text-[11px] text-slate-400 uppercase">
              Calculation Breakdown
            </p>
            <ul className="divide-y divide-white/[0.05] text-xs">
              {explanations.map((line) => (
                <li
                  key={line.label}
                  className="flex flex-wrap items-start justify-between gap-2 py-2 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-medium text-slate-200">
                      {line.label}
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {line.formula}
                    </div>
                    {line.note ? (
                      <div className="text-slate-400">{line.note}</div>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      "shrink-0 font-mono font-medium",
                      line.amountUsd === null
                        ? "text-slate-400"
                        : line.amountUsd < 0
                          ? "text-red-300"
                          : "text-slate-100"
                    )}
                  >
                    {formatUsdOrNull(line.amountUsd)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Workload-specific status confirmation or warnings */}
        {analysis.warnings.length > 0 ? (
          <div className="space-y-1.5 rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-3 text-xs text-amber-200">
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-amber-300 uppercase">
              <Info className="size-3.5" />
              Notices &amp; Caveats
            </div>
            <ul className="space-y-1">
              {analysis.warnings.map((warning) => (
                <li key={warning} className="leading-relaxed">
                  • {warning}
                </li>
              ))}
            </ul>
          </div>
        ) : combinedPipeline.status === "ok" ? (
          <div className="flex items-center gap-2 text-xs text-emerald-300/90">
            <CheckCircle2 className="size-3.5" />
            <span>All pricing and suitability constraints satisfied.</span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
