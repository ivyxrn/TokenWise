import { Suspense } from "react";
import type { Metadata } from "next";
import { ReportPlaceholder } from "@/features/report/report-placeholder";

export const metadata: Metadata = {
  title: "Cost Optimization Report",
  description:
    "Shareable LLM cost analysis and optimization recommendations report.",
};

async function ReportContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ReportPlaceholder reportId={id} />;
}

export default function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-16 text-sm text-slate-400 sm:px-6 sm:py-24 lg:px-8">
          Loading report route…
        </div>
      }
    >
      <ReportContent params={params} />
    </Suspense>
  );
}
