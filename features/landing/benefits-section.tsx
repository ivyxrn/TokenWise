import {
  CheckCircle2,
  Database,
  Gauge,
  GitBranch,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const BENEFITS = [
  {
    code: "AUDIT",
    title: "Deterministic cost math",
    description:
      "Every projection is computed from explicit token formulas and verifiable assumptions rather than opaque LLM estimates.",
    icon: ShieldCheck,
  },
  {
    code: "SCHEMA",
    title: "Natural-language intake",
    description:
      "Translate plain-English architecture notes into structured workload schemas you can inspect and adjust field by field.",
    icon: SlidersHorizontal,
  },
  {
    code: "ROUTING",
    title: "Model routing clarity",
    description:
      "Compare flagship reasoning models against fast, lightweight tiers to isolate where quality requires premium spend.",
    icon: GitBranch,
  },
  {
    code: "LEVERS",
    title: "Caching & batching impact",
    description:
      "Evaluate how repeated system prompts, RAG context reuse, and async batching change your monthly token profile.",
    icon: Gauge,
  },
  {
    code: "REPORTS",
    title: "Persistent shareable reports",
    description:
      "Save workload audits and generate clean report URLs for engineering reviews, founders, and finance stakeholders.",
    icon: Database,
  },
  {
    code: "WORKFLOW",
    title: "Built for real production teams",
    description:
      "Focused workflow without bloated dashboard clutter—get straight from workload sizing to concrete next steps.",
    icon: CheckCircle2,
  },
] as const;

export function BenefitsSection() {
  return (
    <section id="benefits" className="relative border-b border-white/[0.08]">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs font-medium tracking-wider text-emerald-400 uppercase">
            Benefits
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
            Built for engineers who care about cost and clarity
          </h2>
          <p className="text-sm leading-relaxed text-slate-400 sm:text-base">
            Understand where your tokens go before shipping to production or
            scaling user traffic.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <Card
                key={benefit.title}
                className="surface-interactive border-white/[0.08] bg-[#0b111e]/90 ring-0 hover:border-emerald-500/35 hover:bg-[#0e1628] hover:shadow-[0_14px_32px_-16px_rgba(16,185,129,0.18)]"
              >
                <CardHeader className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex size-9 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-300 transition-colors duration-150 group-hover/card:border-emerald-400/40 group-hover/card:text-emerald-200 motion-reduce:transition-none">
                      <Icon className="size-4" />
                    </div>
                    <span className="font-mono text-[10px] tracking-wider text-slate-500">
                      {benefit.code}
                    </span>
                  </div>
                  <CardTitle className="text-base text-slate-100">
                    {benefit.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-sm leading-relaxed text-slate-400">
                    {benefit.description}
                  </CardDescription>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
