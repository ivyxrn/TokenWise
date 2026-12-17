import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function CtaSection() {
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl border border-teal-500/25 bg-gradient-to-br from-[#0c1a28] via-[#0b111e] to-[#081518] p-8 shadow-[0_24px_50px_-20px_rgba(0,0,0,0.65)] sm:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-dot-grid opacity-30 [mask-image:radial-gradient(ellipse_80%_80%_at_80%_50%,#000_20%,transparent_100%)]"
          />
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-3">
              <p className="font-mono text-xs tracking-wider text-teal-300/90 uppercase">
                Ready for workload intake
              </p>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
                Ready to scope your LLM workload?
              </h2>
              <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
                Open the workload intake workspace to configure your models,
                token volume, and caching assumptions.
              </p>
            </div>

            <Link
              href={ROUTES.workload}
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-11 shrink-0 rounded-lg bg-teal-500 px-6 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/20 transition-all duration-150 hover:bg-teal-400 active:translate-y-px motion-reduce:transition-none"
              )}
            >
              Analyse my AI costs
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
