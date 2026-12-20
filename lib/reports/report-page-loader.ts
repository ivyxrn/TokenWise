import {
  FixedWindowRateLimiter,
  resolveClientIp,
} from "@/lib/ai/rate-limit";
import {
  DEFAULT_REPORT_READ_RATE_LIMIT_PER_MIN,
  getRuntimeGuardEnv,
} from "@/lib/env";
import {
  getPersistedReportForGuest,
  type GuestReportLookupResult,
  type ReportsRepository,
} from "@/lib/reports/repository";

const defaultReportReadRateLimiter = new FixedWindowRateLimiter(
  DEFAULT_REPORT_READ_RATE_LIMIT_PER_MIN
);

export type LoadReportPageResult =
  | GuestReportLookupResult
  | {
      status: "rate_limited";
      retryAfterSeconds: number;
    };

export interface LoadReportPageDependencies {
  rateLimiter?: FixedWindowRateLimiter;
  trustProxyHeaders?: boolean;
  repository?: ReportsRepository | null;
}

/**
 * Rate-limited server loader for `/report/[id]` guest access.
 * Enforces IP-based throttling before querying Supabase or verifying tokens.
 */
export async function loadReportPageForRequest(params: {
  reportId: string;
  shareToken: string | null | undefined;
  requestHeaders: Pick<Headers, "get">;
  deps?: LoadReportPageDependencies;
}): Promise<LoadReportPageResult> {
  const env = getRuntimeGuardEnv();
  const deps = params.deps ?? {};
  const rateLimiter =
    deps.rateLimiter ??
    (env.REPORT_READ_RATE_LIMIT_PER_MIN ===
    DEFAULT_REPORT_READ_RATE_LIMIT_PER_MIN
      ? defaultReportReadRateLimiter
      : new FixedWindowRateLimiter(env.REPORT_READ_RATE_LIMIT_PER_MIN));
  const trustProxyHeaders =
    deps.trustProxyHeaders ?? env.TRUSTED_PROXY_HEADERS;

  const clientKey = resolveClientIp(params.requestHeaders, trustProxyHeaders);
  const rateCheck = rateLimiter.check(clientKey);
  if (!rateCheck.allowed) {
    return {
      status: "rate_limited",
      retryAfterSeconds: rateCheck.retryAfterSeconds,
    };
  }

  return getPersistedReportForGuest({
    reportId: params.reportId,
    shareToken: params.shareToken,
    repository: deps.repository,
  });
}
