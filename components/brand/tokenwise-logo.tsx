import { cn } from "@/lib/utils";

interface TokenWiseLogoProps {
  className?: string;
  showTagline?: boolean;
}

export function TokenWiseLogo({
  className,
  showTagline = false,
}: TokenWiseLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <div className="relative flex size-8 items-center justify-center rounded-lg border border-teal-400/30 bg-gradient-to-br from-teal-500/20 via-emerald-500/10 to-slate-900 shadow-sm shadow-teal-950/50">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="size-4 text-teal-300"
        >
          <path
            d="M4 7.5L12 3.5L20 7.5V16.5L12 20.5L4 16.5V7.5Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M12 8V16M8.5 10H15.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="flex flex-col">
        <span className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
          Token<span className="text-teal-400">Wise</span>
        </span>
        {showTagline ? (
          <span className="text-[11px] leading-none text-slate-400">
            LLM Cost Optimizer
          </span>
        ) : null}
      </div>
    </div>
  );
}
