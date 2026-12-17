import Link from "next/link";
import { AlertCircle, ArrowLeft, Clock, Lock, ShieldX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type ReportUnavailableReason =
  | "not_found"
  | "corrupt_snapshot"
  | "unavailable"
  | "rate_limited";

export interface ReportUnavailableViewProps {
  reason: ReportUnavailableReason;
  retryAfterSeconds?: number;
}

function getReasonCopy(
  reason: ReportUnavailableReason,
  retryAfterSeconds?: number
): {
  badge: string;
  title: string;
  description: string;
  detail: string;
} {
  switch (reason) {
    case "rate_limited":
      return {
        badge: "Rate Limit Reached",
        title: "Too many report access attempts",
        description: `Please wait ${retryAfterSeconds ?? 60} seconds before reloading this private report link.`,
        detail:
          "Guest report lookups are rate-limited to protect shared links from brute-force requests.",
      };
    case "corrupt_snapshot":
      return {
        badge: "Snapshot Validation Error",
        title: "Saved report snapshot could not be verified",
        description:
          "The stored report payload failed schema validation and cannot be displayed safely.",
        detail:
          "TokenWise refuses to render unvalidated financial figures rather than approximating missing values.",
      };
    case "unavailable":
      return {
        badge: "Storage Unavailable",
        title: "Report storage is temporarily unavailable",
        description:
          "This server could not reach persistent report storage right now. Please try again shortly.",
        detail:
          "You can still configure workloads and run live session calculations on the workload page.",
      };
    case "not_found":
    default:
      return {
        badge: "Private Report Unavailable",
        title: "Report unavailable or link invalid",
        description:
          "This report does not exist, the private sharing token is missing or invalid, or the share link was revoked.",
        detail:
          "Access requires the full private sharing URL generated when the report was saved. Report identifiers alone never grant access.",
      };
  }
}

export function ReportUnavailableView({
  reason,
  retryAfterSeconds,
}: ReportUnavailableViewProps) {
  const copy = getReasonCopy(reason, retryAfterSeconds);
  const Icon =
    reason === "rate_limited"
      ? Clock
      : reason === "corrupt_snapshot" || reason === "unavailable"
        ? AlertCircle
        : reason === "not_found"
          ? Lock
          : ShieldX;

  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <div className="space-y-6">
        <Badge
          variant="outline"
          className="h-7 gap-2 border-amber-400/30 bg-amber-500/10 px-3 font-mono text-xs text-amber-200"
        >
          <Icon className="size-3.5" />
          {copy.badge}
        </Badge>

        <Card className="border-white/[0.08] bg-[#0b111e] ring-0">
          <CardHeader className="space-y-2 border-b border-white/[0.07] pb-4">
            <CardTitle className="text-2xl text-slate-50">{copy.title}</CardTitle>
            <CardDescription className="text-sm leading-relaxed text-slate-300">
              {copy.description}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 pt-5">
            <p className="rounded-lg border border-white/[0.07] bg-[#080d18]/80 p-3.5 text-xs leading-relaxed text-slate-400">
              {copy.detail}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={ROUTES.workload}
                className={cn(
                  buttonVariants(),
                  "h-10 rounded-lg bg-teal-500 px-4 text-sm font-semibold text-slate-950 hover:bg-teal-400"
                )}
              >
                Analyse AI workloads
              </Link>
              <Link
                href={ROUTES.home}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "h-10 rounded-lg border-white/15 bg-white/[0.03] px-4 text-sm text-slate-200 hover:border-teal-400/40 hover:bg-white/[0.06]"
                )}
              >
                <ArrowLeft className="size-4" />
                Back to landing page
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
