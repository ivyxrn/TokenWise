"use client";

import { Info, Layers, SlidersHorizontal, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  QUALITY_REQUIREMENT_OPTIONS,
  WORKLOAD_TASK_OPTIONS,
  type WorkloadDraft,
  type WorkloadFieldErrors,
  type WorkloadFieldKey,
} from "@/features/workload/schemas";
import {
  PROVIDER_CATALOG,
  getDefaultModelForProvider,
  getModelsForProvider,
  type ProviderId,
} from "@/lib/providers";
import { cn } from "@/lib/utils";

interface WorkloadFormProps {
  workload: WorkloadDraft;
  workloadIndex: number;
  errors: WorkloadFieldErrors;
  onChange: (updated: WorkloadDraft) => void;
  onBlurField: (field: WorkloadFieldKey) => void;
}

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-white/15 bg-[#080d18] px-3 py-2 text-sm text-slate-100 transition-colors duration-150 focus-visible:border-teal-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/35 aria-invalid:border-red-500/70 aria-invalid:focus-visible:ring-red-500/30";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs text-red-400">
      {message}
    </p>
  );
}

export function WorkloadForm({
  workload,
  workloadIndex,
  errors,
  onChange,
  onBlurField,
}: WorkloadFormProps) {
  const models = getModelsForProvider(workload.provider);
  const hasUnknownModel =
    Boolean(workload.model) &&
    !models.some((model) => model.id === workload.model);
  const prefixId = `workload-${workload.id}`;

  const updateField = <K extends keyof WorkloadDraft>(
    key: K,
    value: WorkloadDraft[K]
  ) => {
    onChange({
      ...workload,
      [key]: value,
    });
  };

  const handleProviderChange = (nextProvider: ProviderId | "") => {
    const nextModel = nextProvider
      ? getDefaultModelForProvider(nextProvider)
      : "";
    onChange({
      ...workload,
      provider: nextProvider,
      model: nextModel,
    });
  };

  return (
    <div className="space-y-8 rounded-2xl border border-white/[0.09] bg-[#0b111e]/95 p-5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.75)] sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <span className="font-mono text-xs text-teal-400">
            WORKLOAD #{String(workloadIndex + 1).padStart(2, "0")}
          </span>
          <h2 className="mt-1 text-lg font-semibold text-slate-100 sm:text-xl">
            {workload.name.trim() || "New AI Workload"}
          </h2>
        </div>
        {workload.model ? (
          <span className="rounded-md border border-white/10 bg-[#080d18] px-2.5 py-1 font-mono text-xs text-slate-300">
            {workload.provider}/{workload.model}
          </span>
        ) : null}
      </div>

      {/* A & B: Basic Information + Provider/Model */}
      <fieldset className="space-y-4">
        <legend className="flex items-center gap-2 font-mono text-xs tracking-wider text-slate-300 uppercase">
          <Layers className="size-3.5 text-teal-400" />
          Basic Information &amp; Model
        </legend>

        <div className="space-y-2">
          <Label htmlFor={`${prefixId}-name`}>
            Workload name <span className="text-teal-400">*</span>
          </Label>
          <Input
            id={`${prefixId}-name`}
            type="text"
            placeholder="e.g. Customer Support Bot"
            value={workload.name}
            onChange={(e) => updateField("name", e.target.value)}
            onBlur={() => onBlurField("name")}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${prefixId}-name-error` : undefined}
          />
          <FieldError id={`${prefixId}-name-error`} message={errors.name} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${prefixId}-provider`}>
              Provider <span className="text-teal-400">*</span>
            </Label>
            <select
              id={`${prefixId}-provider`}
              className={SELECT_CLASS}
              value={workload.provider}
              onChange={(e) =>
                handleProviderChange(e.target.value as ProviderId | "")
              }
              onBlur={() => onBlurField("provider")}
              aria-invalid={Boolean(errors.provider)}
              aria-describedby={
                errors.provider ? `${prefixId}-provider-error` : undefined
              }
            >
              <option value="">Select a provider</option>
              {PROVIDER_CATALOG.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
            <FieldError
              id={`${prefixId}-provider-error`}
              message={errors.provider}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${prefixId}-model`}>
              Model <span className="text-teal-400">*</span>
            </Label>
            <select
              id={`${prefixId}-model`}
              className={cn(SELECT_CLASS, "font-mono text-xs sm:text-sm")}
              value={workload.model}
              disabled={models.length === 0}
              onChange={(e) => updateField("model", e.target.value)}
              onBlur={() => onBlurField("model")}
              aria-invalid={Boolean(errors.model)}
              aria-describedby={
                errors.model ? `${prefixId}-model-error` : undefined
              }
            >
              {models.length === 0 ? (
                <option value="">Choose a provider first</option>
              ) : (
                <>
                  {hasUnknownModel ? (
                    <option value={workload.model}>
                      Unsupported model: {workload.model}
                    </option>
                  ) : null}
                  {models.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.label} ({model.family}
                      {model.availability !== "available"
                        ? ` · ${model.availability}`
                        : ""}
                      )
                    </option>
                  ))}
                </>
              )}
            </select>
            <FieldError
              id={`${prefixId}-model-error`}
              message={errors.model}
            />
          </div>
        </div>
      </fieldset>

      {/* C: Usage Information */}
      <fieldset className="space-y-4 border-t border-white/[0.08] pt-6">
        <legend className="flex items-center gap-2 font-mono text-xs tracking-wider text-slate-300 uppercase">
          <SlidersHorizontal className="size-3.5 text-teal-400" />
          Usage &amp; Token Volume
        </legend>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor={`${prefixId}-requests`}>
              Requests per month <span className="text-teal-400">*</span>
            </Label>
            <Input
              id={`${prefixId}-requests`}
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="10000"
              className="font-mono"
              value={workload.requestsPerMonth}
              onChange={(e) => updateField("requestsPerMonth", e.target.value)}
              onBlur={() => onBlurField("requestsPerMonth")}
              aria-invalid={Boolean(errors.requestsPerMonth)}
              aria-describedby={
                errors.requestsPerMonth
                  ? `${prefixId}-requests-error`
                  : undefined
              }
            />
            <FieldError
              id={`${prefixId}-requests-error`}
              message={errors.requestsPerMonth}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${prefixId}-input-tokens`}>
              Avg input tokens / req <span className="text-teal-400">*</span>
            </Label>
            <Input
              id={`${prefixId}-input-tokens`}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="1000"
              className="font-mono"
              value={workload.avgInputTokens}
              onChange={(e) => updateField("avgInputTokens", e.target.value)}
              onBlur={() => onBlurField("avgInputTokens")}
              aria-invalid={Boolean(errors.avgInputTokens)}
              aria-describedby={
                errors.avgInputTokens
                  ? `${prefixId}-input-tokens-error`
                  : undefined
              }
            />
            <FieldError
              id={`${prefixId}-input-tokens-error`}
              message={errors.avgInputTokens}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${prefixId}-output-tokens`}>
              Avg output tokens / req <span className="text-teal-400">*</span>
            </Label>
            <Input
              id={`${prefixId}-output-tokens`}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="300"
              className="font-mono"
              value={workload.avgOutputTokens}
              onChange={(e) => updateField("avgOutputTokens", e.target.value)}
              onBlur={() => onBlurField("avgOutputTokens")}
              aria-invalid={Boolean(errors.avgOutputTokens)}
              aria-describedby={
                errors.avgOutputTokens
                  ? `${prefixId}-output-tokens-error`
                  : undefined
              }
            />
            <FieldError
              id={`${prefixId}-output-tokens-error`}
              message={errors.avgOutputTokens}
            />
          </div>
        </div>
      </fieldset>

      {/* D & E: Task Type & Quality Requirement */}
      <fieldset className="space-y-5 border-t border-white/[0.08] pt-6">
        <legend className="flex items-center gap-2 font-mono text-xs tracking-wider text-slate-300 uppercase">
          <Sparkles className="size-3.5 text-teal-400" />
          Task Profile &amp; Quality Target
        </legend>

        <div className="space-y-2">
          <Label htmlFor={`${prefixId}-task-type`}>
            Task type <span className="text-teal-400">*</span>
          </Label>
          <select
            id={`${prefixId}-task-type`}
            className={SELECT_CLASS}
            value={workload.taskType}
            onChange={(e) =>
              updateField(
                "taskType",
                e.target.value as WorkloadDraft["taskType"]
              )
            }
            onBlur={() => onBlurField("taskType")}
            aria-invalid={Boolean(errors.taskType)}
            aria-describedby={
              errors.taskType ? `${prefixId}-task-type-error` : undefined
            }
          >
            {WORKLOAD_TASK_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} — {option.description}
              </option>
            ))}
          </select>
          <FieldError
            id={`${prefixId}-task-type-error`}
            message={errors.taskType}
          />
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-200">
              Quality requirement <span className="text-teal-400">*</span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Info className="size-3.5 text-teal-400/80" />
              Guides model routing tolerance
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Quality requirement"
            className="grid gap-3 sm:grid-cols-3"
          >
            {QUALITY_REQUIREMENT_OPTIONS.map((option) => {
              const selected = workload.qualityRequirement === option.value;
              const radioId = `${prefixId}-quality-${option.value}`;
              return (
                <label
                  key={option.value}
                  htmlFor={radioId}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3.5 transition-all duration-150 focus-within:ring-2 focus-within:ring-teal-500/45 motion-reduce:transition-none",
                    selected
                      ? "border-teal-400/50 bg-teal-500/10"
                      : "border-white/10 bg-[#080d18]/80 hover:border-white/25"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <input
                      id={radioId}
                      type="radio"
                      name={`${prefixId}-quality`}
                      value={option.value}
                      checked={selected}
                      onChange={() =>
                        updateField("qualityRequirement", option.value)
                      }
                      onBlur={() => onBlurField("qualityRequirement")}
                      className="accent-teal-400"
                    />
                    <span className="text-sm font-medium text-slate-100">
                      {option.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    {option.helper}
                  </p>
                </label>
              );
            })}
          </div>
          <FieldError
            id={`${prefixId}-quality-error`}
            message={errors.qualityRequirement}
          />
        </div>
      </fieldset>

      {/* F: Optimization Opportunities */}
      <fieldset className="space-y-5 border-t border-white/[0.08] pt-6">
        <legend className="font-mono text-xs tracking-wider text-slate-300 uppercase">
          Optimization Opportunities
        </legend>

        <div className="grid gap-6 sm:grid-cols-2">
          {/* Repeated Prefix % */}
          <div className="space-y-2.5 rounded-xl border border-white/[0.07] bg-[#080d18]/75 p-4">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`${prefixId}-prefix-pct`}>
                Repeated input prefix (%)
              </Label>
              <div className="flex items-center gap-1.5">
                <Input
                  id={`${prefixId}-prefix-pct`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  className="h-8 w-20 text-right font-mono text-xs"
                  value={workload.repeatedPrefixPercentage}
                  onChange={(e) =>
                    updateField("repeatedPrefixPercentage", e.target.value)
                  }
                  onBlur={() => onBlurField("repeatedPrefixPercentage")}
                  aria-invalid={Boolean(errors.repeatedPrefixPercentage)}
                  aria-describedby={`${prefixId}-prefix-help ${
                    errors.repeatedPrefixPercentage
                      ? `${prefixId}-prefix-error`
                      : ""
                  }`.trim()}
                />
                <span className="font-mono text-xs text-slate-400">%</span>
              </div>
            </div>

            <input
              type="range"
              aria-label="Repeated input prefix percentage slider"
              min={0}
              max={100}
              step={1}
              value={Math.min(
                100,
                Math.max(0, Number(workload.repeatedPrefixPercentage) || 0)
              )}
              onChange={(e) =>
                updateField("repeatedPrefixPercentage", e.target.value)
              }
              onBlur={() => onBlurField("repeatedPrefixPercentage")}
              className="w-full cursor-pointer accent-teal-400"
            />

            <p
              id={`${prefixId}-prefix-help`}
              className="text-xs leading-relaxed text-slate-400"
            >
              Repeated system prompts, tools, or shared documents help estimate
              prompt caching opportunities.
            </p>
            <FieldError
              id={`${prefixId}-prefix-error`}
              message={errors.repeatedPrefixPercentage}
            />
          </div>

          {/* Batchable Requests % */}
          <div className="space-y-2.5 rounded-xl border border-white/[0.07] bg-[#080d18]/75 p-4">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`${prefixId}-batch-pct`}>
                Requests waitable up to 24h (%)
              </Label>
              <div className="flex items-center gap-1.5">
                <Input
                  id={`${prefixId}-batch-pct`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  className="h-8 w-20 text-right font-mono text-xs"
                  value={workload.batchableRequestsPercentage}
                  onChange={(e) =>
                    updateField("batchableRequestsPercentage", e.target.value)
                  }
                  onBlur={() => onBlurField("batchableRequestsPercentage")}
                  aria-invalid={Boolean(errors.batchableRequestsPercentage)}
                  aria-describedby={`${prefixId}-batch-help ${
                    errors.batchableRequestsPercentage
                      ? `${prefixId}-batch-error`
                      : ""
                  }`.trim()}
                />
                <span className="font-mono text-xs text-slate-400">%</span>
              </div>
            </div>

            <input
              type="range"
              aria-label="Requests that can wait up to 24 hours percentage slider"
              min={0}
              max={100}
              step={1}
              value={Math.min(
                100,
                Math.max(0, Number(workload.batchableRequestsPercentage) || 0)
              )}
              onChange={(e) =>
                updateField("batchableRequestsPercentage", e.target.value)
              }
              onBlur={() => onBlurField("batchableRequestsPercentage")}
              className="w-full cursor-pointer accent-emerald-400"
            />

            <p
              id={`${prefixId}-batch-help`}
              className="text-xs leading-relaxed text-slate-400"
            >
              Asynchronous jobs that can wait up to 24 hours enable batch
              pricing opportunities.
            </p>
            <FieldError
              id={`${prefixId}-batch-error`}
              message={errors.batchableRequestsPercentage}
            />
          </div>
        </div>
      </fieldset>
    </div>
  );
}
