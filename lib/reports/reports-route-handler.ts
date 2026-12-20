import { NextResponse } from "next/server";
import {
  FixedWindowRateLimiter,
  resolveClientIp,
} from "@/lib/ai/rate-limit";
import { buildAuthoritativeCalculationOptions } from "@/lib/cost-engine/analyze-route-handler";
import { analyzeWorkloadPortfolio } from "@/lib/cost-engine/analyze-workloads";
import { buildPersistedCostReportV1 } from "@/lib/cost-engine/schemas";
import {
  DEFAULT_REPORT_CREATE_RATE_LIMIT_PER_MIN,
  getRuntimeGuardEnv,
} from "@/lib/env";
import {
  ReportPersistenceError,
  getDefaultReportsRepository,
  logSafePersistenceError,
  type ReportsRepository,
} from "@/lib/reports/repository";
import {
  createReportRequestSchema,
  type CreateReportResponse,
} from "@/lib/reports/schemas";
import { PRIVATE_REPORT_RESPONSE_HEADERS } from "@/lib/reports/security-headers";
import {
  buildPrivateReportPath,
  buildPrivateReportUrl,
  generateManagementToken,
  generateReportId,
  generateShareToken,
  hashReportToken,
} from "@/lib/reports/tokens";
import type { SerializableCostCalculationOptions } from "@/types/report";

const defaultCreateReportRateLimiter = new FixedWindowRateLimiter(
  DEFAULT_REPORT_CREATE_RATE_LIMIT_PER_MIN
);

export interface CreateReportRouteDependencies {
  rateLimiter?: FixedWindowRateLimiter;
  trustProxyHeaders?: boolean;
  now?: () => Date;
  nodeEnv?: string;
  repository?: ReportsRepository | null;
  analyzePortfolio?: typeof analyzeWorkloadPortfolio;
}

export function resolveRequestOrigin(
  request: Request,
  trustProxyHeaders: boolean
): string | null {
  if (trustProxyHeaders) {
    const forwardedHost = request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim();
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim();
    if (
      forwardedHost &&
      (forwardedProto === "https" || forwardedProto === "http") &&
      /^[A-Za-z0-9.:-]+$/.test(forwardedHost)
    ) {
      return `${forwardedProto}://${forwardedHost}`;
    }
  }

  try {
    const url = new URL(request.url);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.origin;
    }
  } catch {
    // Fall back to relative path when request URL has no valid HTTP(S) origin.
  }

  return null;
}

/**
 * Server-side handler for `POST /api/reports`.
 * Ignores any client-supplied totals, recalculates deterministically on the
 * server, persists an immutable `PersistedCostReportV1` snapshot + hashed share
 * & management tokens in Supabase, and returns the private share URL once.
 */
export async function handleCreateReportPost(
  request: Request,
  deps: CreateReportRouteDependencies = {}
): Promise<NextResponse> {
  const env = getRuntimeGuardEnv();
  const rateLimiter =
    deps.rateLimiter ??
    (env.REPORT_CREATE_RATE_LIMIT_PER_MIN ===
    DEFAULT_REPORT_CREATE_RATE_LIMIT_PER_MIN
      ? defaultCreateReportRateLimiter
      : new FixedWindowRateLimiter(env.REPORT_CREATE_RATE_LIMIT_PER_MIN));
  const trustProxyHeaders =
    deps.trustProxyHeaders ?? env.TRUSTED_PROXY_HEADERS;

  const clientKey = resolveClientIp(request.headers, trustProxyHeaders);
  const rateCheck = rateLimiter.check(clientKey);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: {
          code: "RATE_LIMITED",
          message:
            "Too many report generation requests. Please wait a moment and try again.",
        },
      },
      {
        status: 429,
        headers: {
          ...PRIVATE_REPORT_RESPONSE_HEADERS,
          "Retry-After": String(rateCheck.retryAfterSeconds),
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch (err) {
    if (!(err instanceof ReportPersistenceError)) {
      logSafePersistenceError({
        operation: "reports.create",
        code: "UNEXPECTED_ERROR",
        status: 500,
      });
    }
    return NextResponse.json(
      {
        error: {
          code: "INVALID_REQUEST",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400, headers: PRIVATE_REPORT_RESPONSE_HEADERS }
    );
  }

  const parsed = createReportRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstMessage =
      parsed.error.issues[0]?.message ?? "Invalid report creation request.";
    return NextResponse.json(
      {
        error: {
          code: "INVALID_REQUEST",
          message: firstMessage,
        },
      },
      { status: 400, headers: PRIVATE_REPORT_RESPONSE_HEADERS }
    );
  }

  const repository =
    deps.repository === undefined
      ? getDefaultReportsRepository()
      : deps.repository;

  if (!repository) {
    return NextResponse.json(
      {
        error: {
          code: "PERSISTENCE_UNAVAILABLE",
          message:
            "Report storage is not configured on this server yet. Your analysis results remain available in this session.",
        },
      },
      { status: 503, headers: PRIVATE_REPORT_RESPONSE_HEADERS }
    );
  }

  const nowDate = (deps.now ?? (() => new Date()))();
  const { serverOptions } = buildAuthoritativeCalculationOptions({
    clientOptions: parsed.data.options,
    now: nowDate,
    nodeEnv: deps.nodeEnv,
  });

  try {
    const runPortfolio = deps.analyzePortfolio ?? analyzeWorkloadPortfolio;
    const summary = runPortfolio(parsed.data.workloads, serverOptions);

    const serializableOptions: SerializableCostCalculationOptions = {
      asOfDate: serverOptions.asOfDate,
      allowPreviewModels: serverOptions.allowPreviewModels,
      enterpriseAccess: serverOptions.enterpriseAccess
        ? { enabled: serverOptions.enterpriseAccess.enabled }
        : undefined,
      cacheAssumptions: serverOptions.cacheAssumptions,
      routing: serverOptions.routing,
      committedCapacity: serverOptions.committedCapacity,
    };

    const reportId = generateReportId();
    const createdAt = nowDate.toISOString();
    const snapshot = buildPersistedCostReportV1({
      id: reportId,
      createdAt,
      workloads: parsed.data.workloads,
      calculationOptions: serializableOptions,
      summary,
    });

    const shareToken = generateShareToken();
    const managementToken = generateManagementToken();
    const shareTokenHash = hashReportToken(shareToken);
    const managementTokenHash = hashReportToken(managementToken);

    await repository.insertReport({
      report: snapshot,
      shareTokenHash,
      managementTokenHash,
    });

    const origin = resolveRequestOrigin(request, trustProxyHeaders);
    const sharePath = buildPrivateReportPath(reportId, shareToken);
    const shareUrl = buildPrivateReportUrl(reportId, shareToken, origin);

    const payload: CreateReportResponse = {
      reportId,
      createdAt,
      asOfDate: snapshot.asOfDate,
      catalogVerifiedDate: snapshot.catalogVerifiedDate,
      shareUrl,
      sharePath,
      managementToken,
    };

    return NextResponse.json(payload, {
      status: 201,
      headers: PRIVATE_REPORT_RESPONSE_HEADERS,
    });
  } catch (err) {
    if (!(err instanceof ReportPersistenceError)) {
      logSafePersistenceError({
        operation: "reports.create",
        code: "UNEXPECTED_ERROR",
        status: 500,
      });
    }
    return NextResponse.json(
      {
        error: {
          code: "PERSISTENCE_FAILED",
          message:
            "Unable to save your report right now. Your calculated results remain visible below so you can retry.",
        },
      },
      { status: 500, headers: PRIVATE_REPORT_RESPONSE_HEADERS }
    );
  }
}
