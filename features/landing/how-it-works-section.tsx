import { Cpu, MessageSquareText, Share2 } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const STEPS = [
  {
    number: "01",
    tag: "INTAKE",
    title: "Capture your workload",
    description:
      "Start with structured volume parameters or describe your AI feature in plain English—such as request frequency, prompt length, and output size.",
    icon: MessageSquareText,
  },
  {
    number: "02",
    tag: "MODELING",
    title: "Model token economics deterministically",
    description:
      "TokenWise runs transparent, repeatable calculations across input tokens, output tokens, and prompt-caching assumptions—never guesswork.",
    icon: Cpu,
  },
  {
    number: "03",
    tag: "REPORTING",
    title: "Review & share optimization levers",
    description:
      "Inspect model-tiering, caching, and prompt-efficiency trade-offs in a clean breakdown and share the persisted report link with your team.",
    icon: Share2,
  },
] as const;

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="border-b border-white/[0.08] bg-[#070c17]"
    >
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-xs font-medium tracking-wider text-teal-400 uppercase">
            How it works
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
            From raw workload description to clear unit economics
          </h2>
          <p className="text-sm leading-relaxed text-slate-400 sm:text-base">
            Designed around how engineering teams actually scope and review LLM
            architecture decisions.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <Card
                key={step.number}
                className="surface-interactive border-white/[0.08] bg-[#0b111e] ring-0 hover:border-teal-500/35 hover:bg-[#0d1526] hover:shadow-[0_14px_32px_-16px_rgba(20,184,166,0.2)]"
              >
                <CardHeader className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex size-10 items-center justify-center rounded-lg border border-teal-500/20 bg-teal-500/10 text-teal-300 transition-colors duration-150 group-hover/card:border-teal-400/40 group-hover/card:text-teal-200 motion-reduce:transition-none">
                      <Icon className="size-5" />
                    </div>
                    <span className="font-mono text-[11px] tracking-wider text-slate-400">
                      {step.number} · {step.tag}
                    </span>
                  </div>
                  <CardTitle className="text-lg text-slate-100">
                    {step.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-sm leading-relaxed text-slate-400">
                    {step.description}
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
