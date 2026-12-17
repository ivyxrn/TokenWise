"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AssumptionsWarningsPanel } from "@/features/report/assumptions-warnings-panel";
import { CostComparisonChart } from "@/features/report/cost-comparison-chart";
import { LeverBreakdownCard } from "@/features/report/lever-breakdown-card";
import { PortfolioComparisonTable } from "@/features/report/portfolio-comparison-table";
import { PortfolioKpiCards } from "@/features/report/portfolio-kpi-cards";
import { TopCandidatesPanel } from "@/features/report/top-candidates-panel";
import { WorkloadAnalysisCard } from "@/features/report/workload-analysis-card";
import {
  buildAnalysisFingerprint,
  parseCalculationOptionsDraft,
  requestWorkloadAnalysis,
  type CalculationOptionsDraft,
  type CalculationOptionsFieldErrors,
} from "@/features/workload/analysis-client";
import { CalculationOptionsPanel } from "@/features/workload/calculation-options-panel";
import { SaveReportPanel } from "@/features/workload/save-report-panel";
import {
  getQualityRequirementLabel,
  getTaskTypeLabel,
} from "@/features/workload/schemas";
import { getModelLabel, getProviderById } from "@/lib/providers";
import type { AnalyzeWorkloadResponse } from "@/types/report";
import type { WorkloadConfig } from "@/types/workload";

export interface StoredAnalysisState {
  response: AnalyzeWorkloadResponse;
  fingerprint: string;
}

interface WorkloadReviewProps {
  workloads: readonly WorkloadConfig[];
  optionsDraft: CalculationOptionsDraft;
  analysisState: StoredAnalysisState | null;
  onChangeOptions: (updated: CalculationOptionsDraft) => void;
  onAnalysisComplete: (next: StoredAnalysisState) => void;
  onBackToEdit: () => void;
}

export function WorkloadReview({
  workloads,
  optionsDraft,
  analysisState,
  onChangeOptions,
  onAnalysisComplete,
  onBackToEdit,
}: WorkloadReviewProps) {
  const [optionErrors, setOptionErrors] =
    useState<CalculationOptionsFieldErrors>({});
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const parsedOptions = parseCalculationOptionsDraft(optionsDraft);
  const currentFingerprint =
    parsedOptions.valid && parsedOptions.options
      ? buildAnalysisFingerprint(workloads, parsedOptions.options)
      : null;

  const hasFreshAnalysis = Boolean(
    analysisState &&
      currentFingerprint &&
      analysisState.fingerprint === currentFingerprint
  );
  const hasStaleAnalysis = Boolean(
    analysisState &&
      (!currentFingerprint || analysisState.fingerprint !== currentFingerprint)
  );

  const totalMonthlyRequests = workloads.reduce(
    (sum, item) => sum + item.requestsPerMonth,
    0
  );
  const totalMonthlyInputTokens = workloads.reduce(
    (sum, item) => sum + item.requestsPerMonth * item.avgInputTokens,
    0
  );
  const totalMonthlyOutputTokens = workloads.reduce(
    (sum, item) => sum + item.requestsPerMonth * item.avgOutputTokens,
    0
  );

  const handleChangeOptions = (updated: CalculationOptionsDraft) => {
    setApiError(null);
    const recheck = parseCalculationOptionsDraft(updated);
    setOptionErrors(recheck.valid ? {} : recheck.errors);
    onChangeOptions(updated);
  };

  const handleAnalyzeCosts = async () => {
    const check = parseCalculationOptionsDraft(optionsDraft);
    if (!check.valid || !check.options) {
      setOptionErrors(check.errors);
      setApiError("Fix the highlighted calculation option errors first.");
      return;
    }

    setOptionErrors({});
    setApiError(null);
    setIsAnalyzing(true);

    try {
      const result = await requestWorkloadAnalysis({
        workloads,
        options: check.options,
      });

      if (!result.ok) {
        setApiError(result.message);
        return;
      }

      const fingerprint = buildAnalysisFingerprint(workloads, check.options);
      onAnalysisComplete({
        response: result.data,
        fingerprint,
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 font-mono text-xs text-emerald-300">
            <CheckCircle2 className="size-4" />
            ALL WORKLOADS VALIDATED ({workloads.length})
          </div>
          <h2 className="text-xl font-semibold text-slate-50">
            Review configured AI workloads &amp; run cost analysis
          </h2>
          <p className="text-sm text-slate-300">
            Verify workload parameters, adjust explicit caching or routing
            assumptions below, and run deterministic server-side cost
            calculations.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={onBackToEdit}
          className="h-10 shrink-0 rounded-lg border-white/15 bg-[#080d18] px-4 text-sm text-slate-100 hover:border-teal-400/40 hover:bg-[#0d1526]"
        >
          <ArrowLeft className="size-4" />
          Back to edit workloads
        </Button>
      </div>

      {/* Deterministic token & request volume totals */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-white/[0.08] bg-[#0b111e] ring-0">
          <CardHeader className="pb-1">
            <CardDescription className="font-mono text-xs uppercase">
              Configured Workloads
            </CardDescription>
            <CardTitle className="font-mono text-2xl text-slate-50">
              {workloads.length}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="border-white/[0.08] bg-[#0b111e] ring-0">
          <CardHeader className="pb-1">
            <CardDescription className="font-mono text-xs uppercase">
              Total Monthly Requests
            </CardDescription>
            <CardTitle className="font-mono text-2xl text-teal-300">
              {totalMonthlyRequests.toLocaleString()}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="border-white/[0.08] bg-[#0b111e] ring-0">
          <CardHeader className="pb-1">
            <CardDescription className="font-mono text-xs uppercase">
              Monthly Token Throughput
            </CardDescription>
            <CardTitle className="font-mono text-lg text-slate-100 sm:text-xl">
              {totalMonthlyInputTokens.toLocaleString()} in /{" "}
              {totalMonthlyOutputTokens.toLocaleString()} out
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Calculation Options + Analyse CTA */}
      <CalculationOptionsPanel
        draft={optionsDraft}
        errors={optionErrors}
        workloads={workloads}
        onChange={handleChangeOptions}
      />

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0b111e]/90 p-4 sm:flex-row sm:items-center sm:px-6">
        <p className="text-xs text-slate-400">
          Calculations execute server-side via{" "}
          <span className="font-mono text-slate-200">
            POST /api/workload/analyze
          </span>{" "}
          using verified pricing and fail-closed policies.
        </p>

        <Button
          type="button"
          size="lg"
          disabled={isAnalyzing}
          onClick={handleAnalyzeCosts}
          className="h-11 shrink-0 rounded-lg bg-teal-500 px-6 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/20 transition-all duration-150 hover:bg-teal-400 active:translate-y-px disabled:opacity-60 motion-reduce:transition-none"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Calculating AI costs…
            </>
          ) : (
            <>
              <Calculator className="size-4" />
              {hasFreshAnalysis || hasStaleAnalysis
                ? "Re-run cost analysis"
                : "Analyse AI costs"}
            </>
          )}
        </Button>
      </div>

      {apiError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-300" />
          <p>{apiError}</p>
        </div>
      ) : null}

      {hasStaleAnalysis && !isAnalyzing ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <p>
            Workloads or calculation options changed since your previous run.
            Previous cost figures are hidden so stale results are never shown —
            click <strong>Re-run cost analysis</strong> for updated numbers.
          </p>
        </div>
      ) : null}

      {/* Connected Milestone B Results Dashboard OR Pre-Analysis Workload Summary */}
      {hasFreshAnalysis && analysisState ? (
        <div className="space-y-6 border-t border-white/[0.08] pt-6">
          <PortfolioKpiCards
            summary={analysisState.response.summary}
            catalogVerifiedDate={
              analysisState.response.meta.catalogVerifiedDate
            }
          />

          <div className="grid gap-6 xl:grid-cols-12">
            <div className="xl:col-span-6">
              <CostComparisonChart summary={analysisState.response.summary} />
            </div>
            <div className="xl:col-span-6">
              <LeverBreakdownCard summary={analysisState.response.summary} />
            </div>
          </div>

          <PortfolioComparisonTable summary={analysisState.response.summary} />

          <AssumptionsWarningsPanel
            summary={analysisState.response.summary}
            catalogVerifiedDate={
              analysisState.response.meta.catalogVerifiedDate
            }
          />

          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-xs tracking-wider text-slate-300 uppercase">
                Per-Workload Analysis &amp; Top Candidates (
                {analysisState.response.summary.workloads.length})
              </h3>
            </div>

            {analysisState.response.summary.workloads.map((analysis, index) => (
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

          {parsedOptions.valid && parsedOptions.options && currentFingerprint ? (
            <SaveReportPanel
              workloads={workloads}
              options={parsedOptions.options}
              fingerprint={currentFingerprint}
            />
          ) : null}
        </div>
      ) : (
        <>
          {/* Pre-Analysis Workload Summary Cards */}
          <div className="space-y-4">
            {workloads.map((workload, index) => {
              const providerName =
                getProviderById(workload.provider)?.name ?? workload.provider;
              const modelName = getModelLabel(
                workload.provider,
                workload.model
              );

              return (
                <Card
                  key={workload.id}
                  className="border-white/[0.09] bg-[#0b111e] ring-0"
                >
                  <CardHeader className="border-b border-white/[0.07] pb-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="font-mono text-xs text-teal-400">
                          WORKLOAD #{String(index + 1).padStart(2, "0")}
                        </span>
                        <CardTitle className="mt-1 text-lg text-slate-100">
                          {workload.name}
                        </CardTitle>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className="border-teal-400/30 bg-teal-500/10 font-mono text-xs text-teal-300"
                        >
                          {providerName}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="border-white/15 bg-[#080d18] font-mono text-xs text-slate-200"
                        >
                          {modelName}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-4">
                    <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <dt className="text-xs text-slate-400">Task Type</dt>
                        <dd className="mt-1 font-medium text-slate-100">
                          {getTaskTypeLabel(workload.taskType)}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs text-slate-400">
                          Quality Requirement
                        </dt>
                        <dd className="mt-1 font-medium text-slate-100">
                          {getQualityRequirementLabel(
                            workload.qualityRequirement
                          )}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs text-slate-400">
                          Requests / Month
                        </dt>
                        <dd className="mt-1 font-mono font-medium text-teal-300">
                          {workload.requestsPerMonth.toLocaleString()}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs text-slate-400">
                          Avg Tokens / Request
                        </dt>
                        <dd className="mt-1 font-mono font-medium text-slate-100">
                          {workload.avgInputTokens.toLocaleString()} in ·{" "}
                          {workload.avgOutputTokens.toLocaleString()} out
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs text-slate-400">
                          Repeated Input Prefix
                        </dt>
                        <dd className="mt-1 font-mono text-slate-200">
                          {workload.repeatedPrefixPercentage}%
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs text-slate-400">
                          Batchable (24h Window)
                        </dt>
                        <dd className="mt-1 font-mono text-slate-200">
                          {workload.batchableRequestsPercentage}%
                        </dd>
                      </div>
                    </dl>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
