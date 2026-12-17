"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  Loader2,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ExtractedWorkloadReview } from "@/features/workload/extracted-workload-review";
import {
  MAX_DESCRIPTION_LENGTH,
  type EditableExtractedWorkload,
  type ExtractedWorkload,
} from "@/features/workload/extraction-schemas";
import { cn } from "@/lib/utils";

interface AiIntakeSectionProps {
  onConfirmExtracted: (workloads: readonly ExtractedWorkload[]) => void;
  onFocusManualForm: () => void;
}

const PLACEHOLDER_DESCRIPTION =
  "We run a customer support chatbot using GPT-4.1. We receive around 50,000 requests per month. Each request contains approximately 1,000 input tokens and generates around 300 output tokens. Most requests are interactive conversations.";

function toEditableItems(
  workloads: readonly ExtractedWorkload[]
): EditableExtractedWorkload[] {
  return workloads.map((extracted, index) => ({
    id:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `ai-workload-${Date.now()}-${index}`,
    extracted,
  }));
}

export function AiIntakeSection({
  onConfirmExtracted,
  onFocusManualForm,
}: AiIntakeSectionProps) {
  const [description, setDescription] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [extractedItems, setExtractedItems] = useState<
    EditableExtractedWorkload[] | null
  >(null);
  const [modelUsed, setModelUsed] = useState<string | undefined>(undefined);

  const trimmedLength = description.trim().length;
  const rawLength = description.length;
  const isOverLimit = rawLength > MAX_DESCRIPTION_LENGTH;

  const handleAnalyse = async () => {
    if (trimmedLength === 0) {
      setErrorMessage(
        "Please enter a plain-English workload description before analysing."
      );
      return;
    }

    if (isOverLimit) {
      setErrorMessage(
        `Description must be ${MAX_DESCRIPTION_LENGTH.toLocaleString()} characters or fewer.`
      );
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/workload/parse", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ description }),
      });

      const payload = (await response.json().catch(() => null)) as {
        workloads?: ExtractedWorkload[];
        meta?: { modelUsed?: string };
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.workloads) {
        setErrorMessage(
          payload?.error?.message ??
            "AI intake is temporarily unavailable. You can configure your workload manually instead."
        );
        return;
      }

      setExtractedItems(toEditableItems(payload.workloads));
      setModelUsed(payload.meta?.modelUsed);
    } catch {
      setErrorMessage(
        "AI intake is temporarily unavailable. You can configure your workload manually instead."
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (extractedItems) {
    return (
      <ExtractedWorkloadReview
        items={extractedItems}
        modelUsed={modelUsed}
        onChangeItems={setExtractedItems}
        onConfirm={() => {
          onConfirmExtracted(extractedItems.map((item) => item.extracted));
          setExtractedItems(null);
          setDescription("");
          setErrorMessage(null);
        }}
        onCancel={() => {
          setExtractedItems(null);
          onFocusManualForm();
        }}
      />
    );
  }

  return (
    <div className="rounded-2xl border border-white/[0.09] bg-[#0b111e]/95 p-5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.75)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="space-y-1.5">
          <Badge
            variant="outline"
            className="h-6 gap-1.5 border-teal-400/25 bg-teal-500/10 px-2.5 font-mono text-[10px] tracking-wider text-teal-300 uppercase"
          >
            <Sparkles className="size-3" />
            Option A · AI Intake (Gemini)
          </Badge>
          <h2 className="text-xl font-semibold tracking-tight text-slate-50">
            Describe your AI workload
          </h2>
          <p className="max-w-2xl text-sm text-slate-300">
            Tell us how your application uses AI. TokenWise will extract your
            workload configuration for review.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onFocusManualForm}
          className="h-9 rounded-lg border-white/15 bg-[#080d18] px-3 text-xs text-slate-200 hover:border-teal-400/40"
        >
          <ArrowDown className="size-3.5" />
          Option B: Configure manually
        </Button>
      </div>

      <div className="mt-5 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="ai-workload-description">
              Plain-English workload description
            </Label>
            <span
              className={cn(
                "font-mono text-xs",
                isOverLimit ? "text-red-400" : "text-slate-400"
              )}
            >
              {rawLength.toLocaleString()} /{" "}
              {MAX_DESCRIPTION_LENGTH.toLocaleString()} chars
            </span>
          </div>

          <textarea
            id="ai-workload-description"
            rows={5}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (errorMessage) {
                setErrorMessage(null);
              }
            }}
            placeholder={PLACEHOLDER_DESCRIPTION}
            aria-invalid={Boolean(errorMessage)}
            aria-describedby="ai-intake-privacy-note"
            className="w-full rounded-xl border border-white/15 bg-[#080d18] px-3.5 py-3 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 transition-colors duration-150 focus-visible:border-teal-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/35 aria-invalid:border-red-500/70"
          />
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="flex flex-col justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-200 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-300" />
              <p>{errorMessage}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onFocusManualForm}
              className="h-8 shrink-0 border-amber-300/35 bg-[#080d18] text-xs text-amber-100 hover:bg-amber-500/20"
            >
              Configure manually
            </Button>
          </div>
        ) : null}

        <div className="flex flex-col justify-between gap-4 pt-1 sm:flex-row sm:items-center">
          <p
            id="ai-intake-privacy-note"
            className="flex items-start gap-2 text-xs leading-relaxed text-slate-400"
          >
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-teal-400/80" />
            <span>
              Your description is processed to extract workload information.
              Review all extracted values before continuing.
            </span>
          </p>

          <Button
            type="button"
            size="lg"
            disabled={isLoading}
            onClick={handleAnalyse}
            className="h-10 shrink-0 rounded-lg bg-teal-500 px-5 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/20 transition-all duration-150 hover:bg-teal-400 disabled:opacity-60"
          >
            {isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Analysing with Gemini...
              </>
            ) : (
              <>
                <Sparkles className="size-4" />
                Analyse with Gemini
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
