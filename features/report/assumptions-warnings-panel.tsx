import { AlertTriangle, Calendar, Info, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { PortfolioCostSummary } from "@/types/cost-engine";

export interface AssumptionsWarningsPanelProps {
  summary: PortfolioCostSummary;
  catalogVerifiedDate?: string;
}

export function AssumptionsWarningsPanel({
  summary,
  catalogVerifiedDate,
}: AssumptionsWarningsPanelProps) {
  const incompleteCachingItems = summary.workloads
    .filter(
      (item) =>
        item.combinedPipeline.caching.status === "incomplete_assumptions" ||
        item.standaloneLevers.caching.status === "incomplete_assumptions"
    )
    .map((item) => {
      const missing = Array.from(
        new Set([
          ...item.combinedPipeline.caching.missingAssumptions,
          ...item.standaloneLevers.caching.missingAssumptions,
        ])
      );
      return {
        workloadId: item.workload.id,
        workloadName: item.workload.name,
        missingAssumptions: missing,
      };
    });

  const previewWorkloads = summary.workloads.filter(
    (item) =>
      item.combinedPipeline.downgrade.isPreviewRecommendation ||
      item.selectionResult.hasPreviewCandidates
  );

  const routingDisclosures = Array.from(
    new Set(
      summary.workloads.map((item) => item.combinedPipeline.routing.split.disclosure)
    )
  );

  const committedStatuses = Array.from(
    new Set(
      summary.workloads.map(
        (item) => item.combinedPipeline.committedCapacity.explanation
      )
    )
  );

  return (
    <Card className="border-amber-400/25 bg-[#0b111e] ring-0">
      <CardHeader className="border-b border-white/[0.07] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-amber-300 uppercase">
              <ShieldAlert className="size-3.5" />
              Assumptions, Disclosures &amp; Warnings
            </span>
            <CardTitle className="text-lg text-slate-100">
              Pricing basis &amp; calculation caveats
            </CardTitle>
          </div>
          <Badge
            variant="outline"
            className="gap-1.5 border-white/15 bg-[#080d18] font-mono text-[11px] text-slate-300"
          >
            <Calendar className="size-3 text-teal-400" />
            Effective {summary.asOfDate}
          </Badge>
        </div>
        <CardDescription className="text-xs text-slate-400">
          All calculation assumptions, unverified parameters, and provider-level
          warnings remain visible directly in the report.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 pt-4 text-xs">
        {/* Core Pricing & Modeling Assumptions */}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-[#080d18]/80 p-3.5">
            <p className="font-mono text-[11px] text-teal-300 uppercase">
              Effective Date &amp; Catalogue
            </p>
            <p className="text-slate-200">
              Pricing date:{" "}
              <span className="font-mono text-slate-100">
                {summary.asOfDate}
              </span>
              {catalogVerifiedDate ? (
                <span className="text-slate-400">
                  {" "}
                  (catalog verified {catalogVerifiedDate})
                </span>
              ) : null}
            </p>
            {summary.unpricedWorkloadCount > 0 ? (
              <p className="font-medium text-amber-200">
                {summary.unpricedWorkloadCount} unpriced or unrunnable{" "}
                {summary.unpricedWorkloadCount === 1
                  ? "workload"
                  : "workloads"}{" "}
                excluded from portfolio savings totals.
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-[#080d18]/80 p-3.5">
            <p className="font-mono text-[11px] text-teal-300 uppercase">
              Routing &amp; Committed-Capacity Assumptions
            </p>
            {routingDisclosures.map((disclosure) => (
              <p key={disclosure} className="leading-relaxed text-slate-300">
                • {disclosure}
              </p>
            ))}
            {committedStatuses.map((note) => (
              <p key={note} className="leading-relaxed text-slate-300">
                • {note}
              </p>
            ))}
          </div>
        </div>

        {/* Incomplete Prompt Caching Assumptions */}
        {incompleteCachingItems.length > 0 ? (
          <div
            role="note"
            className="space-y-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5 text-amber-100"
          >
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-amber-300 uppercase">
              <AlertTriangle className="size-3.5" />
              Incomplete Caching Assumptions
            </div>
            <ul className="space-y-1 text-amber-100/90">
              {incompleteCachingItems.map((entry) => (
                <li key={entry.workloadId}>
                  <span className="font-medium">{entry.workloadName}:</span>{" "}
                  uncertain explicit caching savings are excluded until{" "}
                  <span className="font-mono">
                    {entry.missingAssumptions.join(", ")}
                  </span>{" "}
                  {entry.missingAssumptions.length === 1 ? "is" : "are"}{" "}
                  supplied.
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Preview Candidate Warnings */}
        {previewWorkloads.length > 0 ? (
          <div
            role="note"
            className="space-y-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5 text-amber-100"
          >
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-amber-300 uppercase">
              <AlertTriangle className="size-3.5" />
              Preview Model Candidates Active
            </div>
            <ul className="space-y-1 text-amber-100/90">
              {previewWorkloads.map((item) => {
                const previewNotes = item.selectionResult.candidates
                  .filter((c) => c.isPreview && c.warning)
                  .map((c) => `${c.model.displayName}: ${c.warning}`);
                return (
                  <li key={item.workload.id}>
                    <span className="font-medium">{item.workload.name}:</span>{" "}
                    {previewNotes.join(" · ") ||
                      item.combinedPipeline.downgrade.previewWarning ||
                      "Preview model included with rate-limit/pricing risk."}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {/* General & Provider-Specific Warnings */}
        {summary.warnings.length > 0 ? (
          <div className="space-y-1.5 rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-3.5 text-amber-200">
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-amber-300 uppercase">
              <Info className="size-3.5" />
              Provider &amp; Calculation Warnings ({summary.warnings.length})
            </div>
            <ul className="space-y-1 leading-relaxed">
              {summary.warnings.map((warning) => (
                <li key={warning}>• {warning}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
