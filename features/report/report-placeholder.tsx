import Link from "next/link";
import { ArrowLeft, FileText, Lock } from "lucide-react";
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

interface ReportPlaceholderProps {
  reportId: string;
}

export function ReportPlaceholder({ reportId }: ReportPlaceholderProps) {
  return (
    <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <div className="space-y-8">
        <div className="space-y-4">
          <Badge
            variant="outline"
            className="h-7 gap-2 border-emerald-400/25 bg-emerald-500/10 px-3 font-mono text-xs font-medium text-emerald-300"
          >
            <FileText className="size-3.5" />
            Route Placeholder · /report/{reportId}
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
            Shareable Optimization Report
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            This route will render persisted cost optimization reports fetched
            by report ID. Database persistence and visualization charts are not
            connected in this initialization milestone.
          </p>
        </div>

        <Card className="border-white/[0.08] bg-[#0b111e] ring-0">
          <CardHeader className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <CardTitle className="text-base text-slate-100">
                Requested Report Identifier
              </CardTitle>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-xs text-teal-300">
                <Lock className="size-3" />
                {reportId}
              </span>
            </div>
            <CardDescription className="text-sm text-slate-400">
              In future milestones, TokenWise will load the workload snapshot,
              Recharts cost breakdown, and optimization recommendations stored in
              Supabase for this identifier.
            </CardDescription>
          </CardHeader>
          <CardContent />
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={ROUTES.workload}
            className={cn(
              buttonVariants(),
              "h-10 rounded-lg bg-teal-500 px-4 text-sm font-semibold text-slate-950 hover:bg-teal-400"
            )}
          >
            Go to Workload Intake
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
      </div>
    </section>
  );
}
