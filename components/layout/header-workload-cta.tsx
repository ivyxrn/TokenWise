"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export interface HeaderWorkloadCtaProps {
  /** Optional pathname override for deterministic unit testing. */
  pathnameOverride?: string;
}

export function HeaderWorkloadCta({
  pathnameOverride,
}: HeaderWorkloadCtaProps = {}) {
  const hookPathname = usePathname();
  const pathname = pathnameOverride ?? hookPathname;
  const isOnWorkloadPage = pathname === ROUTES.workload;

  if (isOnWorkloadPage) {
    return (
      <span
        aria-current="page"
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-teal-400/30 bg-teal-500/10 px-3.5 font-mono text-xs font-medium text-teal-300"
      >
        <span className="size-1.5 rounded-full bg-teal-400" aria-hidden="true" />
        Workload workspace
      </span>
    );
  }

  return (
    <Link
      href={ROUTES.workload}
      className={cn(
        buttonVariants({ size: "sm" }),
        "h-9 rounded-lg bg-teal-500 px-3.5 text-xs font-semibold text-slate-950 shadow-sm shadow-teal-500/20 transition-all duration-150 hover:bg-teal-400 active:translate-y-px motion-reduce:transition-none sm:text-sm"
      )}
    >
      Analyse my AI costs
      <ArrowRight className="size-3.5" />
    </Link>
  );
}
