import Link from "next/link";
import { ArrowRight, Calculator, FileText, Layers, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const PIPELINE_STAGES = [
  {
    step: "01",
    label: "Workload Intake",
    detail: "Plain-English description or structured token & request specs",
    icon: Sparkles,
  },
  {
    step: "02",
    label: "Deterministic Engine",
    detail: "Transparent cost modeling across input, output, and cache ratios",
    icon: Calculator,
  },
  {
    step: "03",
    label: "Optimization Report",
    detail: "Actionable routing & caching recommendations via shareable link",
    icon: FileText,
  },
] as const;

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-white/[0.08]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid-subtle opacity-70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-24 h-96 bg-[radial-gradient(ellipse_75%_60%_at_50%_0%,rgba(20,184,166,0.16),transparent)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8 lg:py-32">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="space-y-7 lg:col-span-7">
            <Badge
              variant="outline"
              className="h-7 gap-2 border-teal-400/25 bg-teal-500/10 px-3 text-xs font-medium text-teal-300"
            >
              <Layers className="size-3.5 text-teal-400" />
              TokenWise — LLM Cost Optimizer
            </Badge>

            <h1 className="text-4xl font-semibold tracking-tight text-slate-50 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]">
              Ship AI features with{" "}
              <span className="bg-gradient-to-r from-teal-300 via-emerald-300 to-teal-200 bg-clip-text text-transparent">
                predictable token economics
              </span>
              .
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              TokenWise helps engineering teams model LLM workloads, uncover
              hidden token waste, and identify practical cost optimizations
              before inference bills scale out of control.
            </p>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
              <Link
                href={ROUTES.workload}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "h-11 rounded-lg bg-teal-500 px-6 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/20 hover:bg-teal-400"
                )}
              >
                Analyse my AI costs
                <ArrowRight className="size-4" />
              </Link>

              <Link
                href="/#how-it-works"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-11 rounded-lg border-white/15 bg-white/[0.03] px-6 text-sm font-medium text-slate-200 hover:border-teal-400/40 hover:bg-white/[0.06] hover:text-white"
                )}
              >
                How it works
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/[0.09] bg-[#0b111e]/90 p-5 shadow-2xl shadow-black/40 backdrop-blur-sm sm:p-6">
              <div className="mb-5 flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-emerald-400" />
                  <span className="font-mono text-xs text-slate-300">
                    optimization-pipeline
                  </span>
                </div>
                <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-teal-300">
                  Deterministic
                </span>
              </div>

              <div className="space-y-3.5">
                {PIPELINE_STAGES.map((stage) => {
                  const Icon = stage.icon;
                  return (
                    <div
                      key={stage.step}
                      className="flex items-start gap-3.5 rounded-xl border border-white/[0.07] bg-[#0f172a]/70 p-3.5 transition-colors hover:border-teal-500/30"
                    >
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-teal-500/20 bg-teal-500/10 text-teal-300">
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-teal-400">
                            {stage.step}
                          </span>
                          <h2 className="text-sm font-medium text-slate-100">
                            {stage.label}
                          </h2>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-400">
                          {stage.detail}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
