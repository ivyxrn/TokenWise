"use client";

import { AlertTriangle, Info, Sliders } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  CalculationOptionsDraft,
  CalculationOptionsFieldErrors,
} from "@/features/workload/analysis-client";
import { cn } from "@/lib/utils";
import type { WorkloadConfig } from "@/types/workload";

interface CalculationOptionsPanelProps {
  draft: CalculationOptionsDraft;
  errors: CalculationOptionsFieldErrors;
  workloads: readonly WorkloadConfig[];
  onChange: (updated: CalculationOptionsDraft) => void;
}

export function CalculationOptionsPanel({
  draft,
  errors,
  workloads,
  onChange,
}: CalculationOptionsPanelProps) {
  const anyRepeatedPrefixes = workloads.some(
    (w) => w.repeatedPrefixPercentage > 0
  );

  const update = <K extends keyof CalculationOptionsDraft>(
    key: K,
    value: CalculationOptionsDraft[K]
  ) => {
    onChange({
      ...draft,
      [key]: value,
    });
  };

  return (
    <div className="space-y-5 rounded-2xl border border-white/[0.09] bg-[#0b111e] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 font-mono text-xs text-teal-400 uppercase">
            <Sliders className="size-3.5" />
            Analysis Assumptions &amp; Options
          </div>
          <h3 className="text-base font-semibold text-slate-100">
            Configure optimization assumptions before running calculation
          </h3>
          <p className="text-xs leading-relaxed text-slate-400">
            Leave optional explicit-caching assumptions blank if unknown —
            TokenWise will never claim uncertain caching savings as guaranteed.
          </p>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {/* Model Routing Split */}
        <div className="space-y-3 rounded-xl border border-white/[0.07] bg-[#080d18]/80 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <Label htmlFor="opt-routing-enabled" className="text-sm text-slate-100">
                Model routing traffic split
              </Label>
              <p className="text-xs text-slate-400">
                Assumed percentage of simple requests eligible for a smaller
                suitable model (default: 20% simple / 80% complex; not observed
                traffic).
              </p>
            </div>
            <input
              id="opt-routing-enabled"
              type="checkbox"
              checked={draft.routingEnabled}
              onChange={(e) => update("routingEnabled", e.target.checked)}
              className="mt-1 size-4 cursor-pointer accent-teal-400"
            />
          </div>

          {draft.routingEnabled ? (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="opt-routing-pct"
                  className="text-xs text-slate-300"
                >
                  Assumed simple traffic share (%)
                </Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    id="opt-routing-pct"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    className="h-8 w-20 text-right font-mono text-xs"
                    value={draft.simpleTrafficPercentage}
                    onChange={(e) =>
                      update("simpleTrafficPercentage", e.target.value)
                    }
                    aria-invalid={Boolean(errors.simpleTrafficPercentage)}
                  />
                  <span className="font-mono text-xs text-slate-400">%</span>
                </div>
              </div>
              {errors.simpleTrafficPercentage ? (
                <p role="alert" className="text-xs text-red-400">
                  {errors.simpleTrafficPercentage}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="font-mono text-[11px] text-slate-400">
              Routing split disabled (100% of each workload stays on one model).
            </p>
          )}
        </div>

        {/* Explicit Prompt Caching Assumptions (Optional) */}
        <div className="space-y-3 rounded-xl border border-white/[0.07] bg-[#080d18]/80 p-4">
          <div className="space-y-0.5">
            <span className="text-sm font-medium text-slate-100">
              Explicit caching parameters{" "}
              <span className="font-mono text-[11px] font-normal text-slate-400">
                (optional)
              </span>
            </span>
            <p className="text-xs text-slate-400">
              {anyRepeatedPrefixes
                ? "Only required if an active or recommended model charges explicit cache write or hourly storage fees. Ignored when caching is implicit or unsupported."
                : "No repeated prefixes configured right now; leave blank unless testing explicit cache retention."}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="opt-cache-ttl" className="text-xs text-slate-300">
                Cache TTL
              </Label>
              <select
                id="opt-cache-ttl"
                value={draft.ttlTier}
                onChange={(e) =>
                  update("ttlTier", e.target.value as "short" | "extended")
                }
                className="flex h-8 w-full rounded-md border border-white/15 bg-[#0b111e] px-2 text-xs text-slate-100 focus-visible:border-teal-400 focus-visible:outline-none"
              >
                <option value="short">Short (5m / 30m)</option>
                <option value="extended">Extended (1h / 12h)</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label
                htmlFor="opt-cache-writes"
                className="text-xs text-slate-300"
              >
                Writes / mo
              </Label>
              <Input
                id="opt-cache-writes"
                type="number"
                min={0}
                step={1}
                placeholder="Optional"
                className="h-8 font-mono text-xs"
                value={draft.cacheWritesPerMonth}
                onChange={(e) => update("cacheWritesPerMonth", e.target.value)}
                aria-invalid={Boolean(errors.cacheWritesPerMonth)}
              />
              {errors.cacheWritesPerMonth ? (
                <p role="alert" className="text-[11px] text-red-400">
                  {errors.cacheWritesPerMonth}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <Label
                htmlFor="opt-cache-storage"
                className="text-xs text-slate-300"
              >
                Storage hrs / mo
              </Label>
              <Input
                id="opt-cache-storage"
                type="number"
                min={0}
                step={1}
                placeholder="Optional"
                className="h-8 font-mono text-xs"
                value={draft.storageHoursPerMonth}
                onChange={(e) => update("storageHoursPerMonth", e.target.value)}
                aria-invalid={Boolean(errors.storageHoursPerMonth)}
              />
              {errors.storageHoursPerMonth ? (
                <p role="alert" className="text-[11px] text-red-400">
                  {errors.storageHoursPerMonth}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Policy Opt-ins */}
      <div className="grid gap-4 md:grid-cols-2">
        <label
          htmlFor="opt-committed-capacity"
          className={cn(
            "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
            draft.committedCapacityEnabled
              ? "border-teal-400/45 bg-teal-500/[0.08]"
              : "border-white/[0.07] bg-[#080d18]/75 hover:border-white/20"
          )}
        >
          <input
            id="opt-committed-capacity"
            type="checkbox"
            checked={draft.committedCapacityEnabled}
            onChange={(e) =>
              update("committedCapacityEnabled", e.target.checked)
            }
            className="mt-0.5 size-4 cursor-pointer accent-teal-400"
          />
          <div className="space-y-1 text-xs">
            <span className="block font-medium text-slate-100">
              Assume committed-capacity discount (20% flat)
            </span>
            <span className="flex items-start gap-1.5 text-slate-400">
              <Info className="mt-0.5 size-3.5 shrink-0 text-teal-400" />
              Assumed flat 20% discount applied only to models supporting
              provisioned throughput (assumption only, not a provider quote).
            </span>
          </div>
        </label>

        <label
          htmlFor="opt-allow-preview"
          className={cn(
            "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
            draft.allowPreviewModels
              ? "border-amber-400/45 bg-amber-500/[0.08]"
              : "border-white/[0.07] bg-[#080d18]/75 hover:border-white/20"
          )}
        >
          <input
            id="opt-allow-preview"
            type="checkbox"
            checked={draft.allowPreviewModels}
            onChange={(e) => update("allowPreviewModels", e.target.checked)}
            className="mt-0.5 size-4 cursor-pointer accent-amber-400"
          />
          <div className="space-y-1 text-xs">
            <span className="block font-medium text-slate-100">
              Include preview models in recommendations
            </span>
            <span className="flex items-start gap-1.5 text-slate-400">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-300" />
              Preview models carry availability, SLA, rate-limit, and pricing
              change caveats.
            </span>
          </div>
        </label>
      </div>
    </div>
  );
}
