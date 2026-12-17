"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  parseWorkloadDraft,
  type WorkloadDraft,
} from "@/features/workload/schemas";
import { getModelLabel, getProviderById } from "@/lib/providers";
import { cn } from "@/lib/utils";

interface WorkloadListPanelProps {
  workloads: readonly WorkloadDraft[];
  activeWorkloadId: string;
  showValidationIndicators: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
}

export function WorkloadListPanel({
  workloads,
  activeWorkloadId,
  showValidationIndicators,
  onSelect,
  onAdd,
  onRemove,
}: WorkloadListPanelProps) {
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const canRemove = workloads.length > 1;

  return (
    <aside
      aria-label="Configured workloads"
      className="space-y-4 rounded-2xl border border-white/[0.09] bg-[#0b111e]/95 p-4 shadow-[0_18px_40px_-20px_rgba(0,0,0,0.7)] sm:p-5"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
        <div>
          <p className="font-mono text-[11px] tracking-wider text-teal-400 uppercase">
            Workloads ({workloads.length})
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            Switch entries without losing edits
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setConfirmRemoveId(null);
            onAdd();
          }}
          className="h-8 rounded-lg bg-teal-500/15 px-2.5 text-xs font-medium text-teal-300 border border-teal-400/30 hover:bg-teal-500/25 hover:text-teal-200"
        >
          <Plus className="size-3.5" />
          Add workload
        </Button>
      </div>

      <ul className="space-y-2.5" role="list">
        {workloads.map((workload, index) => {
          const isActive = workload.id === activeWorkloadId;
          const isConfirmingRemove = confirmRemoveId === workload.id;
          const validation = parseWorkloadDraft(workload);
          const providerName =
            getProviderById(workload.provider)?.name ?? "No provider";
          const modelLabel = workload.model
            ? getModelLabel(workload.provider, workload.model)
            : "No model";
          const displayTitle =
            workload.name.trim() || `Untitled workload ${index + 1}`;

          return (
            <li
              key={workload.id}
              className={cn(
                "rounded-xl border transition-all duration-150 motion-reduce:transition-none",
                isActive
                  ? "border-teal-400/45 bg-[#0f1a2d] shadow-[0_0_0_1px_rgba(20,184,166,0.18)]"
                  : "border-white/[0.07] bg-[#080d18]/75 hover:border-white/20 hover:bg-[#0d1525]"
              )}
            >
              <div className="flex items-start justify-between gap-2 p-3">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmRemoveId(null);
                    onSelect(workload.id);
                  }}
                  aria-current={isActive ? "true" : undefined}
                  className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 rounded-md"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-500">
                      #{String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="truncate text-sm font-medium text-slate-100">
                      {displayTitle}
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-slate-400">
                    <span className="truncate">{providerName}</span>
                    <span className="text-slate-600">/</span>
                    <span className="truncate text-teal-300/90">
                      {modelLabel}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between font-mono text-[11px]">
                    <span className="text-slate-400">
                      {workload.requestsPerMonth.trim()
                        ? `${Number(workload.requestsPerMonth).toLocaleString()} req/mo`
                        : "— req/mo"}
                    </span>

                    {showValidationIndicators ? (
                      validation.valid ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="size-3" />
                          Ready
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <AlertCircle className="size-3" />
                          Needs attention
                        </span>
                      )
                    ) : null}
                  </div>
                </button>

                {canRemove ? (
                  <button
                    type="button"
                    aria-label={`Remove ${displayTitle}`}
                    onClick={() => {
                      if (workload.name.trim() === "") {
                        setConfirmRemoveId(null);
                        onRemove(workload.id);
                      } else {
                        setConfirmRemoveId(
                          isConfirmingRemove ? null : workload.id
                        );
                      }
                    }}
                    className="shrink-0 rounded-md p-1.5 text-slate-500 transition-colors hover:bg-red-500/10 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/50"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                ) : null}
              </div>

              {isConfirmingRemove && canRemove ? (
                <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] bg-red-950/20 px-3 py-2 text-xs">
                  <span className="text-red-200">Remove this workload?</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(null)}
                      className="rounded px-2 py-1 text-slate-300 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmRemoveId(null);
                        onRemove(workload.id);
                      }}
                      className="rounded bg-red-500/20 px-2 py-1 font-medium text-red-200 hover:bg-red-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/50"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
