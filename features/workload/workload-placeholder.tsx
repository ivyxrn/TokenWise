import Link from "next/link";
import { ArrowLeft, ArrowRight, Cpu, Sparkles } from "lucide-react";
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

export function WorkloadPlaceholder() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <div className="space-y-8">
        <div className="space-y-4">
          <Badge
            variant="outline"
            className="h-7 gap-2 border-teal-400/25 bg-teal-500/10 px-3 text-xs font-medium text-teal-300"
          >
            <Cpu className="size-3.5" />
            Route Placeholder · /workload
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
            Workload Intake & Cost Analysis
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            This workspace is reserved for structured workload configuration and
            plain-English AI intake. Cost modeling and provider integrations are
            intentionally deferred for the next milestone.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Card className="border-white/[0.08] bg-[#0b111e] ring-0">
            <CardHeader className="space-y-2">
              <div className="flex size-9 items-center justify-center rounded-lg border border-teal-500/20 bg-teal-500/10 text-teal-300">
                <Sparkles className="size-4" />
              </div>
              <CardTitle className="text-base text-slate-100">
                Planned: Plain-English Intake
              </CardTitle>
              <CardDescription className="text-sm text-slate-400">
                Describe an AI feature naturally and extract validated workload
                parameters via Gemini and Zod schemas.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="border-white/[0.08] bg-[#0b111e] ring-0">
            <CardHeader className="space-y-2">
              <div className="flex size-9 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-300">
                <Cpu className="size-4" />
              </div>
              <CardTitle className="text-base text-slate-100">
                Planned: Deterministic Engine
              </CardTitle>
              <CardDescription className="text-sm text-slate-400">
                Compute transparent monthly token costs, model comparisons, and
                optimization recommendations.
              </CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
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
          <Link
            href={ROUTES.report("sample")}
            className={cn(
              buttonVariants({ variant: "secondary" }),
              "h-10 rounded-lg bg-slate-800/80 px-4 text-sm text-slate-100 hover:bg-slate-800"
            )}
          >
            Preview /report/[id] placeholder
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
