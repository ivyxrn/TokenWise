import Link from "next/link";
import { ArrowRight, Layers, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-white/[0.08]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-dot-grid opacity-55 [mask-image:radial-gradient(ellipse_85%_70%_at_50%_20%,#000_40%,transparent_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-28 h-[420px] bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,rgba(20,184,166,0.16),transparent)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8 lg:py-32">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="space-y-7 lg:col-span-6">
            <Badge
              variant="outline"
              className="h-7 gap-2 border-teal-400/25 bg-teal-500/10 px-3 font-mono text-[11px] font-medium tracking-wide text-teal-300"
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

            <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              TokenWise helps engineering teams model LLM workloads, uncover
              hidden token waste, and identify practical cost optimizations
              before inference bills scale out of control.
            </p>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
              <Link
                href={ROUTES.workload}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "h-11 rounded-lg bg-teal-500 px-6 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/20 transition-all duration-150 hover:bg-teal-400 active:translate-y-px motion-reduce:transition-none"
                )}
              >
                Analyse my AI costs
                <ArrowRight className="size-4" />
              </Link>

              <Link
                href="/#how-it-works"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-11 rounded-lg border-white/15 bg-white/[0.03] px-6 text-sm font-medium text-slate-200 transition-all duration-150 hover:border-teal-400/40 hover:bg-white/[0.06] hover:text-white motion-reduce:transition-none"
                )}
              >
                How it works
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 font-mono text-xs text-slate-400">
              <span className="inline-flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-teal-400" />
                7 LLM providers modeled
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                Prompt caching &amp; batch levers
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-teal-400/20 bg-[#080d18]/95 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] ring-1 ring-white/[0.04] backdrop-blur-sm">
              {/* Terminal Window Bar */}
              <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0b1222] px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="size-2.5 rounded-full bg-slate-600/80" />
                    <span className="size-2.5 rounded-full bg-slate-600/80" />
                    <span className="size-2.5 rounded-full bg-teal-400/80" />
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-xs text-slate-300">
                    <Terminal className="size-3.5 text-teal-400" />
                    <span>tokenwise audit</span>
                  </div>
                </div>
                <span className="rounded border border-teal-400/25 bg-teal-500/10 px-2 py-0.5 font-mono text-[10px] tracking-wider text-teal-300 uppercase">
                  Illustrative Preview
                </span>
              </div>

              {/* Terminal Body */}
              <div className="space-y-4 p-5 font-mono text-xs leading-relaxed">
                {/* Section 1: Workload Detection */}
                <div className="space-y-2 rounded-xl border border-white/[0.07] bg-[#0c1324]/80 p-3.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 uppercase tracking-wider">
                      01 · Workload Detection
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-emerald-400">
                      <span className="size-1.5 rounded-full bg-emerald-400" />
                      PARSED
                    </span>
                  </div>
                  <div className="grid gap-1 text-slate-300 sm:grid-cols-2">
                    <div>
                      <span className="text-slate-500">workload:</span>{" "}
                      <span className="text-slate-100">support-rag-v2</span>
                    </div>
                    <div>
                      <span className="text-slate-500">volume:</span>{" "}
                      <span className="text-teal-300">250,000 req/mo</span>
                    </div>
                    <div>
                      <span className="text-slate-500">input_avg:</span>{" "}
                      <span>1,450 tokens</span>
                    </div>
                    <div>
                      <span className="text-slate-500">output_avg:</span>{" "}
                      <span>380 tokens</span>
                    </div>
                  </div>
                </div>

                {/* Section 2: Model Optimization */}
                <div className="space-y-2 rounded-xl border border-white/[0.07] bg-[#0c1324]/80 p-3.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 uppercase tracking-wider">
                      02 · Model Optimization
                    </span>
                    <span className="text-teal-300">QUALITY: GOOD ENOUGH</span>
                  </div>
                  <div className="space-y-1 text-slate-300">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <span className="text-slate-500">baseline:</span>{" "}
                        <span className="text-slate-200">openai/gpt-4o</span>
                      </span>
                      <span className="text-slate-400">flagship tier</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <span className="text-slate-500">candidate:</span>{" "}
                        <span className="text-teal-300">
                          openai/gpt-4o-mini
                        </span>
                      </span>
                      <span className="text-emerald-400">tier-match ok</span>
                    </div>
                  </div>
                </div>

                {/* Section 3: Caching & Routing Analysis */}
                <div className="space-y-2 rounded-xl border border-white/[0.07] bg-[#0c1324]/80 p-3.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 uppercase tracking-wider">
                      03 · Caching &amp; Routing Analysis
                    </span>
                    <span className="text-slate-400">LEVERS FOUND: 2</span>
                  </div>
                  <div className="space-y-1 text-slate-300">
                    <div className="flex items-center justify-between">
                      <span>prompt_prefix_reuse</span>
                      <span className="text-teal-300">
                        65% · cache eligible
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>async_batch_tolerance</span>
                      <span className="text-emerald-300">
                        40% · 24h window
                      </span>
                    </div>
                  </div>
                </div>

                {/* Sample Monthly Savings Banner */}
                <div className="flex flex-col justify-between gap-2 rounded-xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-transparent px-4 py-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="text-[11px] tracking-wider text-emerald-300/90 uppercase">
                      Sample Monthly Savings (Illustrative)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Example only — configure workloads to model real inputs
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-lg font-semibold text-emerald-300">
                      -$1,420/mo
                    </span>
                    <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] text-emerald-300">
                      -48%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
