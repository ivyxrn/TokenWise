import Link from "next/link";
import { TokenWiseLogo } from "@/components/brand/tokenwise-logo";
import { ROUTES } from "@/lib/constants";

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.08] bg-[#050810]">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-10 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="space-y-2">
          <TokenWiseLogo showTagline />
          <p className="max-w-sm text-xs leading-relaxed text-slate-400">
            Deterministic LLM workload modeling and optimization guidance for
            engineering and product teams.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs text-slate-400">
          <Link
            href={ROUTES.home}
            className="transition-colors hover:text-teal-300"
          >
            Overview
          </Link>
          <Link
            href={ROUTES.workload}
            className="transition-colors hover:text-teal-300"
          >
            Workload Intake
          </Link>
          <Link
            href={ROUTES.report("sample")}
            className="transition-colors hover:text-teal-300"
          >
            Sample Report Route
          </Link>
        </div>
      </div>
    </footer>
  );
}
