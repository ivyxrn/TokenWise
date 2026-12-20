import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { TokenWiseLogo } from "@/components/brand/tokenwise-logo";
import { HeaderWorkloadCta } from "@/components/layout/header-workload-cta";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#060a13]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href={ROUTES.home}
          className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
        >
          <TokenWiseLogo />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-2 sm:gap-6"
        >
          <Link
            href="/#how-it-works"
            className="hidden text-sm text-slate-300 transition-colors hover:text-teal-300 sm:inline-block"
          >
            How it works
          </Link>
          <Link
            href="/#benefits"
            className="hidden text-sm text-slate-300 transition-colors hover:text-teal-300 sm:inline-block"
          >
            Benefits
          </Link>
          <Suspense
            fallback={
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
            }
          >
            <HeaderWorkloadCta />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}
