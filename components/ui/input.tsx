import * as React from "react";
import { cn } from "@/lib/utils";

function Input({
  className,
  type,
  ...props
}: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-10 w-full rounded-lg border border-white/15 bg-[#080d18] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 transition-colors duration-150 focus-visible:border-teal-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/35 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-red-500/70 aria-invalid:focus-visible:ring-red-500/30",
        className
      )}
      {...props}
    />
  );
}

export { Input };
