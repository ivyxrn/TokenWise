"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatUsdOrNull } from "@/lib/format";
import type { PortfolioCostSummary } from "@/types/cost-engine";

export interface CostComparisonChartDatum {
  id: string;
  name: string;
  baselineUsd: number | null;
  optimizedUsd: number | null;
  savingsUsd: number | null;
  hasMissingCost: boolean;
}

export interface CostComparisonChartDataResult {
  points: CostComparisonChartDatum[];
  hasAnyPlottableBar: boolean;
  missingCount: number;
}

/**
 * Pure chart dataset builder preserving `null` values rather than coercing
 * unavailable baseline or optimized costs to `$0`.
 */
export function buildCostComparisonChartData(
  summary: PortfolioCostSummary
): CostComparisonChartDataResult {
  const points: CostComparisonChartDatum[] = summary.workloads.map((item) => {
    const baselineUsd = item.baselineMonthlyCostUsd;
    const optimizedUsd = item.combinedPipeline.optimizedMonthlyCostUsd;
    const savingsUsd = item.combinedPipeline.totalMonthlySavingsUsd;
    return {
      id: item.workload.id,
      name: item.workload.name,
      baselineUsd,
      optimizedUsd,
      savingsUsd,
      hasMissingCost: baselineUsd === null || optimizedUsd === null,
    };
  });

  const hasAnyPlottableBar = points.some(
    (p) => p.baselineUsd !== null || p.optimizedUsd !== null
  );
  const missingCount = points.filter((p) => p.hasMissingCost).length;

  return {
    points,
    hasAnyPlottableBar,
    missingCount,
  };
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number | null;
  color?: string;
}

function ChartTooltipContent({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: readonly CustomTooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-white/15 bg-[#080d18]/95 px-3.5 py-2.5 text-xs shadow-xl">
      <p className="mb-1.5 font-medium text-slate-100">{label}</p>
      <div className="space-y-1 font-mono">
        {payload.map((entry) => (
          <div
            key={entry.name ?? "series"}
            className="flex items-center justify-between gap-4"
          >
            <span className="text-slate-300">{entry.name}:</span>
            <span className="font-semibold text-slate-50">
              {formatUsdOrNull(entry.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface CostComparisonChartProps {
  summary: PortfolioCostSummary;
}

export function CostComparisonChart({ summary }: CostComparisonChartProps) {
  const { points, hasAnyPlottableBar, missingCount } =
    buildCostComparisonChartData(summary);

  return (
    <Card className="border-white/[0.09] bg-[#0b111e] ring-0">
      <CardHeader className="border-b border-white/[0.07] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-lg text-slate-100">
              Baseline vs. optimized monthly cost
            </CardTitle>
            <CardDescription className="mt-1 text-xs text-slate-400">
              Visual comparison by workload. Unavailable costs are omitted from
              bars instead of plotted as $0.00.
            </CardDescription>
          </div>
          {missingCount > 0 ? (
            <Badge
              variant="outline"
              className="border-amber-400/35 bg-amber-500/10 font-mono text-[11px] text-amber-200"
            >
              {missingCount} with unavailable series
            </Badge>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        {!hasAnyPlottableBar ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/[0.07] bg-[#080d18]/75 px-4 py-12 text-center">
            <AlertCircle className="size-5 text-amber-300" />
            <p className="text-sm font-medium text-slate-200">
              No plottable cost bars available
            </p>
            <p className="max-w-md text-xs text-slate-400">
              All workloads currently have unavailable baseline and optimized
              costs; unavailable values are never plotted as $0.00.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={points}
                  margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
                >
                  <CartesianGrid
                    stroke="rgba(148, 163, 184, 0.14)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#94a3b8", fontSize: 12 }}
                    axisLine={{ stroke: "rgba(148, 163, 184, 0.2)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val: number) => formatUsdOrNull(val)}
                    width={84}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(20, 184, 166, 0.08)" }}
                    content={<ChartTooltipContent />}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: "12px", color: "#cbd5e1" }}
                  />
                  <Bar
                    dataKey="baselineUsd"
                    name="Baseline / mo"
                    fill="var(--chart-3)"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="optimizedUsd"
                    name="Optimized / mo"
                    fill="var(--chart-1)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {missingCount > 0 ? (
              <p className="font-mono text-[11px] text-amber-200/90">
                Note: {missingCount}{" "}
                {missingCount === 1 ? "workload has" : "workloads have"}{" "}
                missing baseline or optimized pricing (`null`); omitted bars
                indicate unavailable pricing, not $0.00.
              </p>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
