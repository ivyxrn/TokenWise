import { Info, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatUsdOrNull } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  PortfolioCostSummary,
  WorkloadCostAnalysis,
} from "@/types/cost-engine";

export interface LeverBreakdownCardProps {
  summary: PortfolioCostSummary;
}

interface LeverDisplayRow {
  step: string;
  key: keyof PortfolioCostSummary["pipelineLeverTotalsUsd"];
  label: string;
  description: string;
  amountUsd: number | null;
  assumptions: string[];
  hasCostIncrease: boolean;
}

function collectLeverNotes(
  workloads: readonly WorkloadCostAnalysis[],
  key: keyof PortfolioCostSummary["pipelineLeverTotalsUsd"]
): { assumptions: string[]; hasCostIncrease: boolean } {
  const notes = new Set<string>();
  let hasCostIncrease = false;

  for (const item of workloads) {
    const p = item.combinedPipeline;
    if (p.status !== "ok") {
      continue;
    }
    switch (key) {
      case "downgrade":
        if (p.downgrade.savingsUsd < 0) {
          hasCostIncrease = true;
        }
        notes.add(p.downgrade.explanation);
        break;
      case "routing":
        notes.add(p.routing.split.disclosure);
        if (p.routing.status === "not_applicable") {
          notes.add(p.routing.explanation);
        }
        break;
      case "caching":
        if (p.caching.status === "incomplete_assumptions") {
          notes.add(
            `Incomplete assumptions (${p.caching.missingAssumptions.join(", ")}): excluded from guaranteed savings.`
          );
        } else {
          notes.add(p.caching.explanation);
        }
        break;
      case "batch":
        notes.add(p.batch.explanation);
        break;
      case "committedCapacity":
        notes.add(p.committedCapacity.explanation);
        break;
    }
  }

  return {
    assumptions: Array.from(notes),
    hasCostIncrease,
  };
}

export function LeverBreakdownCard({ summary }: LeverBreakdownCardProps) {
  const hasPricedWorkloads =
    summary.pricedWorkloadCount > 0 && summary.totalMonthlySavingsUsd !== null;

  const t = summary.pipelineLeverTotalsUsd;

  const leverDefs: {
    step: string;
    key: keyof PortfolioCostSummary["pipelineLeverTotalsUsd"];
    label: string;
    description: string;
  }[] = [
    {
      step: "STEP 01",
      key: "downgrade",
      label: "Model Downgrade / Selection",
      description:
        "Evaluated first against baseline model rates while honoring quality and frontier guardrails.",
    },
    {
      step: "STEP 02",
      key: "routing",
      label: "Model Routing Split",
      description:
        "Partitions simple vs. complex requests into disjoint traffic slices without double-counting.",
    },
    {
      step: "STEP 03",
      key: "caching",
      label: "Prompt Caching",
      description:
        "Applied per active slice using verified cache read, explicit write, and hourly storage fees.",
    },
    {
      step: "STEP 04",
      key: "batch",
      label: "Batch Processing",
      description:
        "Applied only to batchable share, honoring provider non-stacking rules and 0% batch endpoints.",
    },
    {
      step: "STEP 05",
      key: "committedCapacity",
      label: "Committed Capacity",
      description:
        "Optional assumed flat 20% discount applied last to supported residual spend only.",
    },
  ];

  const rows: LeverDisplayRow[] = leverDefs.map((def) => {
    const rawAmount = hasPricedWorkloads ? t[def.key] : null;
    const { assumptions, hasCostIncrease } = collectLeverNotes(
      summary.workloads,
      def.key
    );
    return {
      ...def,
      amountUsd: rawAmount,
      assumptions,
      hasCostIncrease: hasCostIncrease || (rawAmount !== null && rawAmount < 0),
    };
  });

  const standaloneExamples = summary.workloads.filter(
    (w) => w.baselineStatus === "ok"
  );

  return (
    <Card className="border-white/[0.09] bg-[#0b111e] ring-0">
      <CardHeader className="border-b border-white/[0.07] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-teal-400 uppercase">
              <Layers className="size-3.5" />
              Sequential Optimization Pipeline
            </span>
            <CardTitle className="text-lg text-slate-100">
              Savings breakdown by optimization lever
            </CardTitle>
          </div>
          <Badge
            variant="outline"
            className="border-teal-400/30 bg-teal-500/10 font-mono text-[11px] text-teal-300"
          >
            Zero double-counting (additive)
          </Badge>
        </div>
        <CardDescription className="text-xs text-slate-400">
          Each lever operates on residual traffic and active model rates from
          the prior step so sequential savings sum cleanly to total portfolio
          savings.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3 pt-4">
        {rows.map((row) => {
          const isNegative = row.amountUsd !== null && row.amountUsd < 0;
          const isPositive = row.amountUsd !== null && row.amountUsd > 0;

          return (
            <div
              key={row.key}
              className="rounded-xl border border-white/[0.07] bg-[#080d18]/80 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-teal-400">
                      {row.step}
                    </span>
                    <h3 className="text-sm font-medium text-slate-100">
                      {row.label}
                    </h3>
                    {isNegative || row.hasCostIncrease ? (
                      <Badge
                        variant="outline"
                        className="border-red-400/35 bg-red-500/10 font-mono text-[10px] text-red-300"
                      >
                        Cost increase
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-400">{row.description}</p>
                </div>

                <div className="text-right">
                  <span
                    className={cn(
                      "font-mono text-base font-semibold",
                      row.amountUsd === null
                        ? "text-slate-400"
                        : isNegative
                          ? "text-red-300"
                          : isPositive
                            ? "text-emerald-300"
                            : "text-slate-300"
                    )}
                  >
                    {formatUsdOrNull(row.amountUsd)}
                  </span>
                  <p className="font-mono text-[10px] text-slate-500">
                    / month
                  </p>
                </div>
              </div>

              {row.assumptions.length > 0 ? (
                <ul className="mt-2.5 space-y-1 border-t border-white/[0.06] pt-2.5 text-xs text-slate-300">
                  {row.assumptions.slice(0, 3).map((note) => (
                    <li key={note} className="leading-relaxed text-slate-400">
                      • {note}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}

        <div className="flex items-center justify-between rounded-xl border border-white/[0.1] bg-[#080d18] px-4 py-3">
          <span className="font-mono text-xs tracking-wide text-slate-200 uppercase">
            Sequential Pipeline Total
          </span>
          <span
            className={cn(
              "font-mono text-lg font-semibold",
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
          </span>
        </div>

        {standaloneExamples.length > 0 ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-xs text-slate-400">
            <Info className="mt-0.5 size-3.5 shrink-0 text-teal-400" />
            <p>
              Standalone single-lever estimates are evaluated independently
              against each workload&apos;s baseline model (non-additive) and are
              never added into the sequential pipeline total above.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
