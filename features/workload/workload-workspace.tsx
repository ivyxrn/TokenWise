"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AiIntakeSection } from "@/features/workload/ai-intake-section";
import {
  DEFAULT_CALCULATION_OPTIONS_DRAFT,
  type CalculationOptionsDraft,
} from "@/features/workload/analysis-client";
import {
  extractedWorkloadToDraft,
  type ExtractedWorkload,
} from "@/features/workload/extraction-schemas";
import {
  createWorkloadDraft,
  parseWorkloadDraft,
  type WorkloadDraft,
  type WorkloadFieldErrors,
  type WorkloadFieldKey,
} from "@/features/workload/schemas";
import {
  getWorkloadServerSnapshot,
  getWorkloadStoreSnapshot,
  subscribeWorkloadStore,
  updateWorkloadStore,
} from "@/features/workload/storage";
import { WorkloadForm } from "@/features/workload/workload-form";
import { WorkloadListPanel } from "@/features/workload/workload-list-panel";
import {
  WorkloadReview,
  type StoredAnalysisState,
} from "@/features/workload/workload-review";
import type { WorkloadConfig } from "@/types/workload";

type TouchedMap = Record<string, Partial<Record<WorkloadFieldKey, boolean>>>;

const emptySubscribe = () => () => {};

function isUntouchedInitialBlankDraft(
  workloads: readonly WorkloadDraft[]
): boolean {
  if (workloads.length !== 1) {
    return false;
  }
  const only = workloads[0];
  return (
    only.id === "initial-workload-1" &&
    only.name.trim() === "" &&
    only.requestsPerMonth === "10000" &&
    only.avgInputTokens === "1000" &&
    only.avgOutputTokens === "300" &&
    only.repeatedPrefixPercentage === "0" &&
    only.batchableRequestsPercentage === "0"
  );
}

export function WorkloadWorkspace() {
  const store = useSyncExternalStore(
    subscribeWorkloadStore,
    getWorkloadStoreSnapshot,
    getWorkloadServerSnapshot
  );
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const { workloads, activeWorkloadId } = store;

  const [touched, setTouched] = useState<TouchedMap>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [mode, setMode] = useState<"edit" | "review">("edit");
  const [validatedWorkloads, setValidatedWorkloads] = useState<
    WorkloadConfig[]
  >([]);
  const [lastRemoved, setLastRemoved] = useState<{
    workload: WorkloadDraft;
    index: number;
  } | null>(null);
  const [aiAddedBannerCount, setAiAddedBannerCount] = useState<number | null>(
    null
  );
  const [optionsDraft, setOptionsDraft] = useState<CalculationOptionsDraft>(
    DEFAULT_CALCULATION_OPTIONS_DRAFT
  );
  const [analysisState, setAnalysisState] =
    useState<StoredAnalysisState | null>(null);

  const manualSectionRef = useRef<HTMLDivElement | null>(null);

  const activeIndex = Math.max(
    0,
    workloads.findIndex((item) => item.id === activeWorkloadId)
  );
  const activeWorkload = workloads[activeIndex] ?? workloads[0];

  const activeValidation = parseWorkloadDraft(activeWorkload);
  const activeTouched = touched[activeWorkload.id] ?? {};

  const visibleErrors: WorkloadFieldErrors = {};
  for (const [key, message] of Object.entries(activeValidation.errors)) {
    const fieldKey = key as WorkloadFieldKey;
    if (submitAttempted || activeTouched[fieldKey]) {
      visibleErrors[fieldKey] = message;
    }
  }

  const invalidCount = workloads.filter(
    (item) => !parseWorkloadDraft(item).valid
  ).length;

  const handleSelectWorkload = (id: string) => {
    updateWorkloadStore((prev) => ({
      ...prev,
      activeWorkloadId: id,
    }));
  };

  const handleUpdateWorkload = (updated: WorkloadDraft) => {
    updateWorkloadStore((prev) => ({
      ...prev,
      workloads: prev.workloads.map((item) =>
        item.id === updated.id ? updated : item
      ),
    }));
    setLastRemoved(null);
    setAnalysisState(null);
  };

  const handleBlurField = (field: WorkloadFieldKey) => {
    setTouched((prev) => ({
      ...prev,
      [activeWorkload.id]: {
        ...(prev[activeWorkload.id] ?? {}),
        [field]: true,
      },
    }));
  };

  const handleAddWorkload = () => {
    const next = createWorkloadDraft(workloads.length + 1);
    updateWorkloadStore((prev) => ({
      activeWorkloadId: next.id,
      workloads: [...prev.workloads, next],
    }));
    setMode("edit");
    setLastRemoved(null);
    setAiAddedBannerCount(null);
    setAnalysisState(null);
  };

  const handleConfirmExtractedWorkloads = (
    extracted: readonly ExtractedWorkload[]
  ) => {
    if (extracted.length === 0) {
      return;
    }

    updateWorkloadStore((prev) => {
      const converted = extracted.map((item, idx) =>
        extractedWorkloadToDraft(item, prev.workloads.length + idx + 1)
      );
      const baseWorkloads = isUntouchedInitialBlankDraft(prev.workloads)
        ? []
        : prev.workloads;
      const merged = [...baseWorkloads, ...converted];
      return {
        activeWorkloadId: converted[0].id,
        workloads: merged,
      };
    });

    setMode("edit");
    setLastRemoved(null);
    setAiAddedBannerCount(extracted.length);
    setAnalysisState(null);
  };

  const handleFocusManualForm = () => {
    setMode("edit");
    manualSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const handleRemoveWorkload = (id: string) => {
    if (workloads.length <= 1) {
      return;
    }
    const index = workloads.findIndex((item) => item.id === id);
    if (index === -1) {
      return;
    }
    const removedItem = workloads[index];
    updateWorkloadStore((prev) => {
      if (prev.workloads.length <= 1) {
        return prev;
      }
      const remaining = prev.workloads.filter((item) => item.id !== id);
      const nextActiveId =
        prev.activeWorkloadId === id
          ? (remaining[Math.max(0, index - 1)] ?? remaining[0]).id
          : prev.activeWorkloadId;
      return {
        activeWorkloadId: nextActiveId,
        workloads: remaining,
      };
    });
    setLastRemoved({ workload: removedItem, index });
    setAnalysisState(null);
  };

  const handleUndoRemove = () => {
    if (!lastRemoved) {
      return;
    }
    const restored = lastRemoved;
    updateWorkloadStore((prev) => {
      const next = [...prev.workloads];
      const targetIndex = Math.min(restored.index, next.length);
      next.splice(targetIndex, 0, restored.workload);
      return {
        activeWorkloadId: restored.workload.id,
        workloads: next,
      };
    });
    setLastRemoved(null);
    setAnalysisState(null);
  };

  const handleReviewWorkloads = () => {
    setSubmitAttempted(true);

    const results = workloads.map((draft) => ({
      draft,
      result: parseWorkloadDraft(draft),
    }));

    const firstInvalid = results.find((entry) => !entry.result.valid);
    if (firstInvalid) {
      handleSelectWorkload(firstInvalid.draft.id);
      setMode("edit");
      return;
    }

    const validConfigs = results
      .map((entry) => entry.result.data)
      .filter((item): item is WorkloadConfig => Boolean(item));

    setValidatedWorkloads(validConfigs);
    setMode("review");
  };

  return (
    <section className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-dot-grid opacity-45 [mask-image:radial-gradient(ellipse_80%_80%_at_50%_0%,#000_25%,transparent_100%)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        {/* Workspace Header */}
        <div className="mb-8 space-y-4 border-b border-white/[0.08] pb-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge
              variant="outline"
              className="h-7 gap-2 border-teal-400/25 bg-teal-500/10 px-3 font-mono text-[11px] font-medium text-teal-300"
            >
              <Cpu className="size-3.5" />
              {mode === "review"
                ? "WORKLOAD REVIEW & ANALYSIS · STEP 2 OF 2"
                : "WORKLOAD INTAKE · STEP 1 OF 2"}
            </Badge>

            <span className="font-mono text-xs text-slate-400">
              {workloads.length}{" "}
              {workloads.length === 1 ? "workload" : "workloads"} configured
              {isClient ? " · Auto-saved locally" : ""}
            </span>
          </div>

          <div className="max-w-3xl space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
              Configure your AI workloads
            </h1>
            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              Describe your AI workload in plain English using Gemini, or add and
              configure each workload manually below.
            </p>
          </div>
        </div>

        {/* Option A: Plain-English AI Intake */}
        {mode === "edit" ? (
          <div className="mb-8">
            <AiIntakeSection
              onConfirmExtracted={handleConfirmExtractedWorkloads}
              onFocusManualForm={handleFocusManualForm}
            />
          </div>
        ) : null}

        {/* Confirmation banner after adding AI-extracted workloads */}
        {aiAddedBannerCount && mode === "edit" ? (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-300" />
              <span>
                Added{" "}
                <strong className="font-semibold">{aiAddedBannerCount}</strong>{" "}
                {aiAddedBannerCount === 1 ? "workload" : "workloads"} from AI
                extraction. Review or edit any remaining fields below.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAiAddedBannerCount(null)}
              className="text-xs text-emerald-200 underline-offset-4 hover:underline"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* Accidental removal undo banner */}
        {lastRemoved && mode === "edit" ? (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-500/25 bg-teal-500/10 px-4 py-3 text-sm text-slate-100"
          >
            <span>
              Removed{" "}
              <strong className="font-medium text-teal-200">
                {lastRemoved.workload.name.trim() || "Untitled workload"}
              </strong>
              .
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleUndoRemove}
              className="h-8 border-teal-400/35 bg-[#080d18] text-xs text-teal-200 hover:bg-teal-500/20"
            >
              <RotateCcw className="size-3.5" />
              Undo remove
            </Button>
          </div>
        ) : null}

        {mode === "review" ? (
          <WorkloadReview
            workloads={validatedWorkloads}
            optionsDraft={optionsDraft}
            analysisState={analysisState}
            onChangeOptions={setOptionsDraft}
            onAnalysisComplete={setAnalysisState}
            onBackToEdit={() => setMode("edit")}
          />
        ) : (
          <div
            ref={manualSectionRef}
            id="manual-workload-form"
            className="scroll-mt-20 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs tracking-wider text-slate-400 uppercase">
                Option B · Manual Workload Configuration
              </span>
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <WorkloadListPanel
                  workloads={workloads}
                  activeWorkloadId={activeWorkload.id}
                  showValidationIndicators={submitAttempted}
                  onSelect={handleSelectWorkload}
                  onAdd={handleAddWorkload}
                  onRemove={handleRemoveWorkload}
                />
              </div>

              <div className="space-y-6 lg:col-span-8">
                {submitAttempted && invalidCount > 0 ? (
                  <div
                    role="alert"
                    className="flex items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-300" />
                    <p>
                      {invalidCount}{" "}
                      {invalidCount === 1 ? "workload has" : "workloads have"}{" "}
                      validation errors. Fix the highlighted fields before
                      reviewing.
                    </p>
                  </div>
                ) : null}

                <WorkloadForm
                  key={activeWorkload.id}
                  workload={activeWorkload}
                  workloadIndex={activeIndex}
                  errors={visibleErrors}
                  onChange={handleUpdateWorkload}
                  onBlurField={handleBlurField}
                />

                <div className="flex flex-col-reverse items-stretch justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0b111e]/80 p-4 sm:flex-row sm:items-center sm:px-6">
                  <p className="text-xs text-slate-400">
                    All{" "}
                    <span className="font-mono text-slate-200">
                      {workloads.length}
                    </span>{" "}
                    {workloads.length === 1 ? "entry is" : "entries are"}{" "}
                    validated and stored locally in your browser.
                  </p>

                  <Button
                    type="button"
                    size="lg"
                    onClick={handleReviewWorkloads}
                    className="h-11 rounded-lg bg-teal-500 px-6 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/20 transition-all duration-150 hover:bg-teal-400 active:translate-y-px motion-reduce:transition-none"
                  >
                    Review workloads
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
