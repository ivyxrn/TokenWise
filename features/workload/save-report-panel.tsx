"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  Ban,
  Check,
  Copy,
  ExternalLink,
  FilePlus2,
  Loader2,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  requestCreateReport,
  requestManageReportShare,
} from "@/features/workload/analysis-client";
import type { ValidatedCostCalculationOptionsInput } from "@/lib/cost-engine/schemas";
import type { CreateReportResponse } from "@/lib/reports/schemas";
import { cn } from "@/lib/utils";
import type { WorkloadConfig } from "@/types/workload";

export interface SaveReportPanelProps {
  workloads: readonly WorkloadConfig[];
  options: ValidatedCostCalculationOptionsInput;
  fingerprint: string;
  fetchFn?: typeof fetch;
}

interface SavedReportSessionState {
  fingerprint: string;
  report: CreateReportResponse;
  isRevoked: boolean;
}

export function SaveReportPanel({
  workloads,
  options,
  fingerprint,
  fetchFn,
}: SaveReportPanelProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [isManagingShare, setIsManagingShare] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [manageError, setManageError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [savedState, setSavedState] =
    useState<SavedReportSessionState | null>(null);

  const activeSaved =
    savedState && savedState.fingerprint === fingerprint ? savedState : null;

  async function handleSaveReport() {
    setSaveError(null);
    setManageError(null);
    setCopiedLink(false);
    setIsSaving(true);

    const result = await requestCreateReport({
      workloads,
      options,
      fetchFn,
    });

    setIsSaving(false);

    if (!result.ok) {
      setSaveError(result.message);
      return;
    }

    setSavedState({
      fingerprint,
      report: result.data,
      isRevoked: false,
    });
  }

  async function handleCopyLink(url: string) {
    try {
      await navigator.clipboard?.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  }

  async function handleManageShare(action: "revoke" | "rotate") {
    if (!activeSaved) return;
    setManageError(null);
    setCopiedLink(false);
    setIsManagingShare(true);

    const result = await requestManageReportShare({
      reportId: activeSaved.report.reportId,
      action,
      managementToken: activeSaved.report.managementToken,
      fetchFn,
    });

    setIsManagingShare(false);

    if (!result.ok) {
      setManageError(result.message);
      return;
    }

    if (action === "revoke") {
      setSavedState({
        ...activeSaved,
        isRevoked: true,
      });
      return;
    }

    if (result.data.shareUrl && result.data.sharePath) {
      setSavedState({
        fingerprint,
        isRevoked: false,
        report: {
          ...activeSaved.report,
          shareUrl: result.data.shareUrl,
          sharePath: result.data.sharePath,
        },
      });
    }
  }

  return (
    <Card className="border-teal-400/25 bg-[#0b111e] ring-0">
      <CardHeader className="border-b border-white/[0.07] pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <Badge
              variant="outline"
              className="gap-1.5 border-teal-400/30 bg-teal-500/10 font-mono text-[11px] text-teal-300"
            >
              <LockKeyhole className="size-3" />
              Immutable Guest Report Snapshot
            </Badge>
            <CardTitle className="text-lg text-slate-100">
              Save &amp; share this cost optimization report
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed text-slate-400">
              Saving recalculates on the server using today&apos;s authoritative
              pricing, stores an immutable snapshot, and generates an
              unguessable private sharing link. No account required.
            </CardDescription>
          </div>

          {!activeSaved ? (
            <Button
              type="button"
              size="lg"
              disabled={isSaving}
              onClick={handleSaveReport}
              className="h-10 shrink-0 gap-2 rounded-lg bg-teal-500 px-5 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/20 hover:bg-teal-400 disabled:opacity-60"
            >
              {isSaving ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Saving report snapshot…
                </>
              ) : (
                <>
                  <FilePlus2 className="size-4" />
                  {saveError
                    ? "Retry save & generate report"
                    : "Save & Generate Report"}
                </>
              )}
            </Button>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4 text-xs">
        {saveError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-red-200"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-300" />
            <p>{saveError}</p>
          </div>
        ) : null}

        {activeSaved ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-400/25 bg-amber-500/[0.06] p-3 text-amber-100">
              <LockKeyhole className="mt-0.5 size-4 shrink-0 text-amber-300" />
              <p className="leading-relaxed text-slate-200">
                <strong className="font-medium text-amber-200">
                  Private bearer URL:
                </strong>{" "}
                Anyone who possesses this link can view your saved report. Report
                IDs alone never grant access, and saved figures remain locked to{" "}
                <span className="font-mono text-slate-100">
                  {activeSaved.report.asOfDate}
                </span>
                .
              </p>
            </div>

            {activeSaved.isRevoked ? (
              <div
                role="status"
                className="flex flex-col gap-3 rounded-xl border border-red-500/30 bg-red-500/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <p className="font-medium text-red-200">
                    Private share link revoked
                  </p>
                  <p className="text-slate-300">
                    The previous link now returns unavailable immediately. You
                    can issue a fresh replacement link for this snapshot.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={isManagingShare}
                  onClick={() => handleManageShare("rotate")}
                  className="shrink-0 gap-1.5 bg-teal-500 text-slate-950 hover:bg-teal-400"
                >
                  {isManagingShare ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="size-3.5" />
                  )}
                  Generate new share link
                </Button>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-emerald-300 uppercase">
                    Report Saved · {activeSaved.report.reportId}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Locked {activeSaved.report.asOfDate}
                  </span>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    readOnly
                    aria-label="Private report sharing URL"
                    value={activeSaved.report.shareUrl}
                    className="h-9 w-full rounded-lg border border-white/15 bg-[#080d18] px-3 font-mono text-xs text-slate-100 select-all focus:outline-none"
                  />
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyLink(activeSaved.report.shareUrl)}
                      className="h-9 gap-1.5 border-white/15 bg-[#080d18] text-slate-100 hover:border-teal-400/40"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="size-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          Copy link
                        </>
                      )}
                    </Button>
                    <Link
                      href={activeSaved.report.sharePath}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "h-9 gap-1.5 bg-teal-500 px-3 text-xs font-semibold text-slate-950 hover:bg-teal-400"
                      )}
                    >
                      <ExternalLink className="size-3.5" />
                      Open saved report
                    </Link>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                  <p className="text-[11px] text-slate-400">
                    Need to disable this URL? Revoking or rotating stops the
                    current link immediately (available during this session).
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isManagingShare}
                      onClick={() => handleManageShare("rotate")}
                      className="h-8 gap-1.5 border-white/15 bg-[#080d18] text-[11px] text-slate-200 hover:border-teal-400/40"
                    >
                      {isManagingShare ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <RefreshCw className="size-3" />
                      )}
                      Rotate link
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isManagingShare}
                      onClick={() => handleManageShare("revoke")}
                      className="h-8 gap-1.5 border-red-500/30 bg-red-500/10 text-[11px] text-red-200 hover:border-red-400/50 hover:bg-red-500/20"
                    >
                      <Ban className="size-3" />
                      Revoke link
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {manageError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-red-200"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-300" />
                <p>{manageError}</p>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-slate-400">
            Nothing is persisted until you click{" "}
            <span className="text-slate-200">Save &amp; Generate Report</span>.
            Your local browser drafts stay untouched.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
