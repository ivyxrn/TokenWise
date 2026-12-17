"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  countMissingExtractedFields,
  type EditableExtractedWorkload,
  type ExtractedWorkload,
  type FieldProvenance,
} from "@/features/workload/extraction-schemas";
import {
  QUALITY_REQUIREMENT_OPTIONS,
  WORKLOAD_TASK_OPTIONS,
} from "@/features/workload/schemas";
import {
  PROVIDER_CATALOG,
  getDefaultModelForProvider,
  getModelsForProvider,
  type ProviderId,
} from "@/lib/providers";
import { cn } from "@/lib/utils";

interface ExtractedWorkloadReviewProps {
  items: readonly EditableExtractedWorkload[];
  modelUsed?: string;
  onChangeItems: (next: EditableExtractedWorkload[]) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-white/15 bg-[#080d18] px-3 py-2 text-sm text-slate-100 transition-colors duration-150 focus-visible:border-teal-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/35";

function ProvenanceBadge({ provenance }: { provenance: FieldProvenance }) {
  if (provenance === "provided") {
    return (
      <Badge
        variant="outline"
        className="h-5 border-emerald-400/30 bg-emerald-500/10 px-2 font-mono text-[10px] tracking-wide text-emerald-300 uppercase"
      >
        Provided
      </Badge>
    );
  }
  if (provenance === "inferred") {
    return (
      <Badge
        variant="outline"
        className="h-5 border-sky-400/30 bg-sky-500/10 px-2 font-mono text-[10px] tracking-wide text-sky-300 uppercase"
      >
        Inferred
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="h-5 border-amber-400/35 bg-amber-500/15 px-2 font-mono text-[10px] tracking-wide text-amber-300 uppercase"
    >
      Missing
    </Badge>
  );
}

function createBlankExtractedItem(index: number): EditableExtractedWorkload {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `extracted-${Date.now()}-${index}`;

  return {
    id,
    extracted: {
      workloadName: { value: null, provenance: "missing", note: null },
      provider: { value: null, provenance: "missing", note: null },
      model: { value: null, provenance: "missing", note: null },
      unresolvedModelName: null,
      requestsPerMonth: { value: null, provenance: "missing", note: null },
      inputTokensPerRequest: { value: null, provenance: "missing", note: null },
      outputTokensPerRequest: { value: null, provenance: "missing", note: null },
      taskType: { value: null, provenance: "missing", note: null },
      qualityRequirement: { value: null, provenance: "missing", note: null },
      repeatedPrefixPercentage: {
        value: null,
        provenance: "missing",
        note: null,
      },
      batchEligiblePercentage: {
        value: null,
        provenance: "missing",
        note: null,
      },
    },
  };
}

function nextProvenanceForEdit(
  current: FieldProvenance,
  hasValue: boolean
): FieldProvenance {
  if (!hasValue) {
    return "missing";
  }
  return current === "missing" ? "provided" : current;
}

export function ExtractedWorkloadReview({
  items,
  modelUsed,
  onChangeItems,
  onConfirm,
  onCancel,
}: ExtractedWorkloadReviewProps) {
  const totalMissing = items.reduce(
    (sum, item) => sum + countMissingExtractedFields(item.extracted),
    0
  );

  const updateWorkload = (
    itemId: string,
    updater: (prev: ExtractedWorkload) => ExtractedWorkload
  ) => {
    onChangeItems(
      items.map((item) =>
        item.id === itemId
          ? { ...item, extracted: updater(item.extracted) }
          : item
      )
    );
  };

  const handleAddItem = () => {
    onChangeItems([...items, createBlankExtractedItem(items.length + 1)]);
  };

  const handleRemoveItem = (itemId: string) => {
    if (items.length <= 1) {
      return;
    }
    onChangeItems(items.filter((item) => item.id !== itemId));
  };

  return (
    <div className="space-y-6 rounded-2xl border border-teal-400/25 bg-[#0a101d]/95 p-5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.8)] sm:p-6">
      <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="h-6 gap-1.5 border-teal-400/30 bg-teal-500/10 px-2.5 font-mono text-[10px] text-teal-300 uppercase"
            >
              <Sparkles className="size-3" />
              AI Extraction Review · {items.length}{" "}
              {items.length === 1 ? "workload" : "workloads"}
            </Badge>
            {modelUsed ? (
              <span className="font-mono text-[11px] text-slate-400">
                model: {modelUsed}
              </span>
            ) : null}
          </div>
          <h3 className="text-lg font-semibold text-slate-50 sm:text-xl">
            Review &amp; edit extracted workload details
          </h3>
          <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
            Confirm or adjust every field below before adding to your workspace.
            Existing manual workloads will be preserved.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleAddItem}
          className="h-9 shrink-0 rounded-lg border-teal-400/30 bg-teal-500/10 text-xs text-teal-200 hover:bg-teal-500/20"
        >
          <Plus className="size-3.5" />
          Add extracted workload
        </Button>
      </div>

      {/* Provenance Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#080d18] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[11px] text-slate-400 uppercase">
            Provenance:
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <ProvenanceBadge provenance="provided" /> Explicitly stated
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <ProvenanceBadge provenance="inferred" /> Reasonably inferred
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <ProvenanceBadge provenance="missing" /> Needs input
          </span>
        </div>

        {totalMissing > 0 ? (
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-amber-300">
            <AlertTriangle className="size-3.5" />
            {totalMissing} missing {totalMissing === 1 ? "field" : "fields"}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
            <CheckCircle2 className="size-3.5" />
            All fields populated
          </span>
        )}
      </div>

      <div className="space-y-5">
        {items.map((item, idx) => {
          const w = item.extracted;
          const models = w.provider.value
            ? getModelsForProvider(w.provider.value)
            : [];
          const hasUnresolvedModel =
            Boolean(w.unresolvedModelName) && w.model.value === null;
          const prefix = `extracted-${item.id}`;

          return (
            <div
              key={item.id}
              className="space-y-5 rounded-xl border border-white/[0.09] bg-[#080d18]/90 p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-teal-400">
                    EXTRACTED #{String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="text-sm font-medium text-slate-100">
                    {w.workloadName.value || "Unnamed workload"}
                  </span>
                </div>
                {items.length > 1 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove extracted workload ${idx + 1}`}
                    onClick={() => handleRemoveItem(item.id)}
                    className="h-8 px-2 text-xs text-slate-400 hover:bg-red-500/10 hover:text-red-300"
                  >
                    <Trash2 className="size-3.5" />
                    Remove
                  </Button>
                ) : null}
              </div>

              {hasUnresolvedModel ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
                  <p>
                    You mentioned{" "}
                    <span className="font-mono font-semibold text-amber-100">
                      {w.unresolvedModelName}
                    </span>
                    , which is not in our current provider catalog. Select a
                    supported provider and model below to resolve it.
                  </p>
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {/* Workload Name */}
                <div
                  className={cn(
                    "space-y-1.5 rounded-lg p-2.5",
                    w.workloadName.provenance === "missing"
                      ? "border border-amber-400/30 bg-amber-500/[0.04]"
                      : "border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`${prefix}-name`} className="text-xs">
                      Workload name
                    </Label>
                    <ProvenanceBadge provenance={w.workloadName.provenance} />
                  </div>
                  <Input
                    id={`${prefix}-name`}
                    type="text"
                    placeholder="e.g. Customer Support Bot"
                    value={w.workloadName.value ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateWorkload(item.id, (prev) => ({
                        ...prev,
                        workloadName: {
                          ...prev.workloadName,
                          value: val.trim() ? val : null,
                          provenance: nextProvenanceForEdit(
                            prev.workloadName.provenance,
                            val.trim().length > 0
                          ),
                        },
                      }));
                    }}
                  />
                  {w.workloadName.note ? (
                    <p className="text-[11px] text-slate-400">
                      {w.workloadName.note}
                    </p>
                  ) : null}
                </div>

                {/* Provider */}
                <div
                  className={cn(
                    "space-y-1.5 rounded-lg p-2.5",
                    w.provider.provenance === "missing"
                      ? "border border-amber-400/30 bg-amber-500/[0.04]"
                      : "border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`${prefix}-provider`} className="text-xs">
                      Provider
                    </Label>
                    <ProvenanceBadge provenance={w.provider.provenance} />
                  </div>
                  <select
                    id={`${prefix}-provider`}
                    className={SELECT_CLASS}
                    value={w.provider.value ?? ""}
                    onChange={(e) => {
                      const nextProvider = (e.target.value ||
                        null) as ProviderId | null;
                      const firstModel = nextProvider
                        ? getDefaultModelForProvider(nextProvider) || null
                        : null;
                      updateWorkload(item.id, (prev) => ({
                        ...prev,
                        provider: {
                          ...prev.provider,
                          value: nextProvider,
                          provenance: nextProvenanceForEdit(
                            prev.provider.provenance,
                            Boolean(nextProvider)
                          ),
                        },
                        model: {
                          ...prev.model,
                          value: firstModel,
                          provenance: firstModel ? "provided" : "missing",
                        },
                        unresolvedModelName: null,
                      }));
                    }}
                  >
                    <option value="">Missing — select provider</option>
                    {PROVIDER_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {w.provider.note ? (
                    <p className="text-[11px] text-slate-400">
                      {w.provider.note}
                    </p>
                  ) : null}
                </div>

                {/* Model */}
                <div
                  className={cn(
                    "space-y-1.5 rounded-lg p-2.5",
                    w.model.provenance === "missing"
                      ? "border border-amber-400/30 bg-amber-500/[0.04]"
                      : "border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`${prefix}-model`} className="text-xs">
                      Model
                    </Label>
                    <ProvenanceBadge provenance={w.model.provenance} />
                  </div>
                  <select
                    id={`${prefix}-model`}
                    className={cn(SELECT_CLASS, "font-mono text-xs")}
                    disabled={models.length === 0}
                    value={w.model.value ?? ""}
                    onChange={(e) => {
                      const nextModel = e.target.value || null;
                      updateWorkload(item.id, (prev) => ({
                        ...prev,
                        model: {
                          ...prev.model,
                          value: nextModel,
                          provenance: nextProvenanceForEdit(
                            prev.model.provenance,
                            Boolean(nextModel)
                          ),
                        },
                        unresolvedModelName: nextModel
                          ? null
                          : prev.unresolvedModelName,
                      }));
                    }}
                  >
                    <option value="">
                      {models.length === 0
                        ? "Select a provider first"
                        : "Missing — select model"}
                    </option>
                    {w.model.value &&
                    !models.some((m) => m.id === w.model.value) ? (
                      <option value={w.model.value}>
                        Unsupported model: {w.model.value}
                      </option>
                    ) : null}
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                        {m.availability !== "available"
                          ? ` (${m.availability})`
                          : ""}
                      </option>
                    ))}
                  </select>
                  {w.model.note ? (
                    <p className="text-[11px] text-slate-400">{w.model.note}</p>
                  ) : null}
                </div>

                {/* Requests / month */}
                <div
                  className={cn(
                    "space-y-1.5 rounded-lg p-2.5",
                    w.requestsPerMonth.provenance === "missing"
                      ? "border border-amber-400/30 bg-amber-500/[0.04]"
                      : "border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`${prefix}-requests`} className="text-xs">
                      Requests / month
                    </Label>
                    <ProvenanceBadge
                      provenance={w.requestsPerMonth.provenance}
                    />
                  </div>
                  <Input
                    id={`${prefix}-requests`}
                    type="number"
                    min={1}
                    step={1}
                    placeholder="Missing"
                    className="font-mono"
                    value={
                      w.requestsPerMonth.value !== null
                        ? String(w.requestsPerMonth.value)
                        : ""
                    }
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const parsed = raw === "" ? null : Number(raw);
                      updateWorkload(item.id, (prev) => ({
                        ...prev,
                        requestsPerMonth: {
                          ...prev.requestsPerMonth,
                          value:
                            parsed !== null && Number.isFinite(parsed)
                              ? Math.trunc(parsed)
                              : null,
                          provenance: nextProvenanceForEdit(
                            prev.requestsPerMonth.provenance,
                            parsed !== null && Number.isFinite(parsed)
                          ),
                        },
                      }));
                    }}
                  />
                  {w.requestsPerMonth.note ? (
                    <p className="text-[11px] text-slate-400">
                      {w.requestsPerMonth.note}
                    </p>
                  ) : null}
                </div>

                {/* Input tokens / request */}
                <div
                  className={cn(
                    "space-y-1.5 rounded-lg p-2.5",
                    w.inputTokensPerRequest.provenance === "missing"
                      ? "border border-amber-400/30 bg-amber-500/[0.04]"
                      : "border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`${prefix}-input-tokens`} className="text-xs">
                      Input tokens / req
                    </Label>
                    <ProvenanceBadge
                      provenance={w.inputTokensPerRequest.provenance}
                    />
                  </div>
                  <Input
                    id={`${prefix}-input-tokens`}
                    type="number"
                    min={0}
                    step={1}
                    placeholder="Missing"
                    className="font-mono"
                    value={
                      w.inputTokensPerRequest.value !== null
                        ? String(w.inputTokensPerRequest.value)
                        : ""
                    }
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const parsed = raw === "" ? null : Number(raw);
                      updateWorkload(item.id, (prev) => ({
                        ...prev,
                        inputTokensPerRequest: {
                          ...prev.inputTokensPerRequest,
                          value:
                            parsed !== null && Number.isFinite(parsed)
                              ? Math.trunc(parsed)
                              : null,
                          provenance: nextProvenanceForEdit(
                            prev.inputTokensPerRequest.provenance,
                            parsed !== null && Number.isFinite(parsed)
                          ),
                        },
                      }));
                    }}
                  />
                  {w.inputTokensPerRequest.note ? (
                    <p className="text-[11px] text-slate-400">
                      {w.inputTokensPerRequest.note}
                    </p>
                  ) : null}
                </div>

                {/* Output tokens / request */}
                <div
                  className={cn(
                    "space-y-1.5 rounded-lg p-2.5",
                    w.outputTokensPerRequest.provenance === "missing"
                      ? "border border-amber-400/30 bg-amber-500/[0.04]"
                      : "border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor={`${prefix}-output-tokens`}
                      className="text-xs"
                    >
                      Output tokens / req
                    </Label>
                    <ProvenanceBadge
                      provenance={w.outputTokensPerRequest.provenance}
                    />
                  </div>
                  <Input
                    id={`${prefix}-output-tokens`}
                    type="number"
                    min={0}
                    step={1}
                    placeholder="Missing"
                    className="font-mono"
                    value={
                      w.outputTokensPerRequest.value !== null
                        ? String(w.outputTokensPerRequest.value)
                        : ""
                    }
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const parsed = raw === "" ? null : Number(raw);
                      updateWorkload(item.id, (prev) => ({
                        ...prev,
                        outputTokensPerRequest: {
                          ...prev.outputTokensPerRequest,
                          value:
                            parsed !== null && Number.isFinite(parsed)
                              ? Math.trunc(parsed)
                              : null,
                          provenance: nextProvenanceForEdit(
                            prev.outputTokensPerRequest.provenance,
                            parsed !== null && Number.isFinite(parsed)
                          ),
                        },
                      }));
                    }}
                  />
                  {w.outputTokensPerRequest.note ? (
                    <p className="text-[11px] text-slate-400">
                      {w.outputTokensPerRequest.note}
                    </p>
                  ) : null}
                </div>

                {/* Task Type */}
                <div
                  className={cn(
                    "space-y-1.5 rounded-lg p-2.5",
                    w.taskType.provenance === "missing"
                      ? "border border-amber-400/30 bg-amber-500/[0.04]"
                      : "border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`${prefix}-task`} className="text-xs">
                      Task type
                    </Label>
                    <ProvenanceBadge provenance={w.taskType.provenance} />
                  </div>
                  <select
                    id={`${prefix}-task`}
                    className={SELECT_CLASS}
                    value={w.taskType.value ?? ""}
                    onChange={(e) => {
                      const val = (e.target.value || null) as
                        | ExtractedWorkload["taskType"]["value"]
                        | null;
                      updateWorkload(item.id, (prev) => ({
                        ...prev,
                        taskType: {
                          ...prev.taskType,
                          value: val,
                          provenance: nextProvenanceForEdit(
                            prev.taskType.provenance,
                            Boolean(val)
                          ),
                        },
                      }));
                    }}
                  >
                    <option value="">Missing — select task type</option>
                    {WORKLOAD_TASK_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {w.taskType.note ? (
                    <p className="text-[11px] text-slate-400">
                      {w.taskType.note}
                    </p>
                  ) : null}
                </div>

                {/* Quality Requirement */}
                <div
                  className={cn(
                    "space-y-1.5 rounded-lg p-2.5",
                    w.qualityRequirement.provenance === "missing"
                      ? "border border-amber-400/30 bg-amber-500/[0.04]"
                      : "border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`${prefix}-quality`} className="text-xs">
                      Quality requirement
                    </Label>
                    <ProvenanceBadge
                      provenance={w.qualityRequirement.provenance}
                    />
                  </div>
                  <select
                    id={`${prefix}-quality`}
                    className={SELECT_CLASS}
                    value={w.qualityRequirement.value ?? ""}
                    onChange={(e) => {
                      const val = (e.target.value || null) as
                        | ExtractedWorkload["qualityRequirement"]["value"]
                        | null;
                      updateWorkload(item.id, (prev) => ({
                        ...prev,
                        qualityRequirement: {
                          ...prev.qualityRequirement,
                          value: val,
                          provenance: nextProvenanceForEdit(
                            prev.qualityRequirement.provenance,
                            Boolean(val)
                          ),
                        },
                      }));
                    }}
                  >
                    <option value="">Missing — select quality target</option>
                    {QUALITY_REQUIREMENT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {w.qualityRequirement.note ? (
                    <p className="text-[11px] text-slate-400">
                      {w.qualityRequirement.note}
                    </p>
                  ) : null}
                </div>

                {/* Repeated Prefix % */}
                <div
                  className={cn(
                    "space-y-1.5 rounded-lg p-2.5",
                    w.repeatedPrefixPercentage.provenance === "missing"
                      ? "border border-amber-400/30 bg-amber-500/[0.04]"
                      : "border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`${prefix}-prefix-pct`} className="text-xs">
                      Repeated prefix (%)
                    </Label>
                    <ProvenanceBadge
                      provenance={w.repeatedPrefixPercentage.provenance}
                    />
                  </div>
                  <Input
                    id={`${prefix}-prefix-pct`}
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    placeholder="Missing"
                    className="font-mono"
                    value={
                      w.repeatedPrefixPercentage.value !== null
                        ? String(w.repeatedPrefixPercentage.value)
                        : ""
                    }
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const parsed = raw === "" ? null : Number(raw);
                      updateWorkload(item.id, (prev) => ({
                        ...prev,
                        repeatedPrefixPercentage: {
                          ...prev.repeatedPrefixPercentage,
                          value:
                            parsed !== null && Number.isFinite(parsed)
                              ? parsed
                              : null,
                          provenance: nextProvenanceForEdit(
                            prev.repeatedPrefixPercentage.provenance,
                            parsed !== null && Number.isFinite(parsed)
                          ),
                        },
                      }));
                    }}
                  />
                  {w.repeatedPrefixPercentage.note ? (
                    <p className="text-[11px] text-slate-400">
                      {w.repeatedPrefixPercentage.note}
                    </p>
                  ) : null}
                </div>

                {/* Batch Eligible % */}
                <div
                  className={cn(
                    "space-y-1.5 rounded-lg p-2.5",
                    w.batchEligiblePercentage.provenance === "missing"
                      ? "border border-amber-400/30 bg-amber-500/[0.04]"
                      : "border border-transparent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`${prefix}-batch-pct`} className="text-xs">
                      Batchable up to 24h (%)
                    </Label>
                    <ProvenanceBadge
                      provenance={w.batchEligiblePercentage.provenance}
                    />
                  </div>
                  <Input
                    id={`${prefix}-batch-pct`}
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    placeholder="Missing"
                    className="font-mono"
                    value={
                      w.batchEligiblePercentage.value !== null
                        ? String(w.batchEligiblePercentage.value)
                        : ""
                    }
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const parsed = raw === "" ? null : Number(raw);
                      updateWorkload(item.id, (prev) => ({
                        ...prev,
                        batchEligiblePercentage: {
                          ...prev.batchEligiblePercentage,
                          value:
                            parsed !== null && Number.isFinite(parsed)
                              ? parsed
                              : null,
                          provenance: nextProvenanceForEdit(
                            prev.batchEligiblePercentage.provenance,
                            parsed !== null && Number.isFinite(parsed)
                          ),
                        },
                      }));
                    }}
                  />
                  {w.batchEligiblePercentage.note ? (
                    <p className="text-[11px] text-slate-400">
                      {w.batchEligiblePercentage.note}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-white/[0.08] pt-5 sm:flex-row sm:items-center">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          className="h-10 rounded-lg border-white/15 bg-[#080d18] px-4 text-sm text-slate-200 hover:border-teal-400/40"
        >
          Discard &amp; configure manually
        </Button>

        <Button
          type="button"
          size="lg"
          onClick={onConfirm}
          className="h-10 rounded-lg bg-teal-500 px-6 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/20 hover:bg-teal-400"
        >
          Add reviewed workloads
        </Button>
      </div>
    </div>
  );
}
