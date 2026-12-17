import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function CtaSection() {
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl border border-teal-500/25 bg-gradient-to-br from-[#0c1a28] via-[#0b111e] to-[#081518] p-8 shadow-xl shadow-black/30 sm:p-12">
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-3">
              <h2 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
                Ready to scope your LLM workload?
              </h2>
              <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
                Open the workload intake workspace to prepare your token profile
                and cost optimization analysis.
              </p>
            </div>

            <Link
              href={ROUTES.workload}
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-11 shrink-0 rounded-lg bg-teal-500 px-6 text-sm font-semibold text-slate-950 shadow-lg shadow-teal-500/20 hover:bg-teal-400"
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
