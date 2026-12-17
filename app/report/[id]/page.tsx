import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { PersistedReportView } from "@/features/report/persisted-report-view";
import { ReportUnavailableView } from "@/features/report/report-unavailable-view";
import { loadReportPageForRequest } from "@/lib/reports/report-page-loader";

export const metadata: Metadata = {
  title: "Optimization Report",
  robots: {
    index: false,
    follow: false,
  },
};

async function ReportContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const [{ id }, resolvedSearchParams, requestHeaders] = await Promise.all([
    params,
    searchParams,
    headers(),
  ]);

  const rawToken =
    typeof resolvedSearchParams.token === "string"
      ? resolvedSearchParams.token
      : null;

  const result = await loadReportPageForRequest({
    reportId: id,
    shareToken: rawToken,
    requestHeaders,
  });

  if (result.status !== "ok") {
    return (
      <ReportUnavailableView
        reason={result.status}
        retryAfterSeconds={
          result.status === "rate_limited"
            ? result.retryAfterSeconds
            : undefined
        }
      />
    );
  }

  return <PersistedReportView report={result.report} />;
}

export default function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="h-48 animate-pulse rounded-xl border border-white/[0.08] bg-[#0b111e]" />
        </section>
      }
    >
      <ReportContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
