import { AlertCircle, AlertTriangle, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatUsdOrNull } from "@/lib/format";
import type { RankedModelCandidate } from "@/lib/model-selection";
import { cn } from "@/lib/utils";
import type { WorkloadCostAnalysis } from "@/types/cost-engine";

export interface TopCandidatesPanelProps {
  analysis: WorkloadCostAnalysis;
}

const PRICING_STATUS_LABELS: Record<
  RankedModelCandidate["pricingStatus"],
  string
> = {
  estimated: "Workload estimate",
  catalog_only: "Catalog rates only",
  incomplete: "Incomplete pricing",
};

export function TopCandidatesPanel({ analysis }: TopCandidatesPanelProps) {
  const { selectionResult, workload } = analysis;
  const topCandidates = selectionResult.candidates.slice(0, 3);

  return (
    <Card className="border-white/[0.09] bg-[#0b111e] ring-0">
      <CardHeader className="border-b border-white/[0.07] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-teal-400 uppercase">
              <Sparkles className="size-3.5" />
              Top Candidates · {workload.name}
            </span>
            <CardTitle className="text-base text-slate-100">
              Top 3 eligible model recommendations
            </CardTitle>
          </div>
          <Badge
            variant="outline"
            className="border-white/15 bg-[#080d18] font-mono text-[11px] text-slate-300"
          >
            {selectionResult.candidates.length} total eligible
          </Badge>
        </div>
        <CardDescription className="text-xs text-slate-400">
          Ranked strictly by availability, context window compatibility, and
          task quality policy.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3 pt-4">
        {selectionResult.status === "no_eligible_model" ||
        topCandidates.length === 0 ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-200"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-300" />
            <div className="space-y-1">
              <p className="font-medium text-red-100">
                No eligible candidates found
              </p>
              <p className="leading-relaxed">
                {selectionResult.reason ??
                  "No model satisfies the configured quality, suitability, and context requirements."}
              </p>
            </div>
          </div>
        ) : (
          <ol className="space-y-3">
            {topCandidates.map((candidate, index) => (
              <li
                key={candidate.model.id}
                className={cn(
                  "rounded-xl border p-4",
                  index === 0
                    ? "border-teal-400/35 bg-teal-500/[0.05]"
                    : "border-white/[0.07] bg-[#080d18]/80"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-teal-400">
                        #{index + 1}
                      </span>
                      <span className="text-sm font-semibold text-slate-100">
                        {candidate.model.displayName}
                      </span>
                      <Badge
                        variant="outline"
                        className="border-white/15 bg-[#0b111e] font-mono text-[10px] text-slate-300"
                      >
                        {candidate.model.providerName}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={cn(
                          "font-mono text-[10px]",
                          candidate.suitability === "optimal"
                            ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-300"
                            : "border-teal-400/30 bg-teal-500/10 text-teal-200"
                        )}
                      >
                        {candidate.suitability}
                      </Badge>
                    </div>
                    <p className="font-mono text-[11px] text-slate-400">
                      {candidate.model.id} · {candidate.model.tier}
                    </p>
                  </div>

                  <div className="text-right">
                    <div
                      className={cn(
                        "font-mono text-sm font-semibold",
                        candidate.estimatedCostUsd === null
                          ? "text-slate-400"
                          : "text-teal-200"
                      )}
                    >
                      {formatUsdOrNull(candidate.estimatedCostUsd)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                      {PRICING_STATUS_LABELS[candidate.pricingStatus]}
                    </div>
                  </div>
                </div>

                {candidate.isPreview ? (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-300" />
                    <div className="space-y-0.5">
                      <p className="font-medium text-amber-100">
                        Preview Model Warning
                      </p>
                      <p>
                        {candidate.warning ??
                          "Preview model: subject to availability, rate-limit, and pricing changes."}
                        {candidate.availabilityNote
                          ? ` ${candidate.availabilityNote}`
                          : ""}
                      </p>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        )}

        {selectionResult.unpricedSuitableCandidates.length > 0 ? (
          <div className="rounded-xl border border-white/[0.07] bg-[#080d18]/60 p-3 text-xs text-slate-400">
            <span className="font-mono text-[11px] text-slate-300">
              Unpriced suitable models ({selectionResult.unpricedSuitableCandidates.length}
              ):
            </span>{" "}
            {selectionResult.unpricedSuitableCandidates
              .slice(0, 3)
              .map((c) => c.model.displayName)
              .join(", ")}{" "}
            (excluded from cheapest-cost ranking because verified pricing is
            incomplete).
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
