import { NextResponse } from "next/server";
import {
  FixedWindowRateLimiter,
  resolveClientIp,
} from "@/lib/ai/rate-limit";
import {
  DEFAULT_REPORT_READ_RATE_LIMIT_PER_MIN,
  getRuntimeGuardEnv,
} from "@/lib/env";
import {
  ReportPersistenceError,
  getDefaultReportsRepository,
  logSafePersistenceError,
  type ReportsRepository,
} from "@/lib/reports/repository";
import { resolveRequestOrigin } from "@/lib/reports/reports-route-handler";
import {
  manageReportShareRequestSchema,
  reportIdSchema,
  type ManageReportShareResponse,
} from "@/lib/reports/schemas";
import { PRIVATE_REPORT_RESPONSE_HEADERS } from "@/lib/reports/security-headers";
import {
  buildPrivateReportPath,
  buildPrivateReportUrl,
  generateShareToken,
  hashReportToken,
  verifyReportToken,
} from "@/lib/reports/tokens";

const defaultManageShareRateLimiter = new FixedWindowRateLimiter(
  DEFAULT_REPORT_READ_RATE_LIMIT_PER_MIN
);

export interface ManageReportShareDependencies {
  rateLimiter?: FixedWindowRateLimiter;
  trustProxyHeaders?: boolean;
  now?: () => Date;
  repository?: ReportsRepository | null;
}

/**
 * Server-side handler for revoking or rotating a report's private guest share link.
 * Requires the separate 256-bit `managementToken` issued at report creation; knowing
 * the report ID alone never grants permission and never reveals whether a report exists.
 */
export async function handleManageReportSharePost(
  request: Request,
  reportId: string,
  deps: ManageReportShareDependencies = {}
): Promise<NextResponse> {
  const env = getRuntimeGuardEnv();
  const rateLimiter =
    deps.rateLimiter ??
    (env.REPORT_READ_RATE_LIMIT_PER_MIN ===
    DEFAULT_REPORT_READ_RATE_LIMIT_PER_MIN
      ? defaultManageShareRateLimiter
      : new FixedWindowRateLimiter(env.REPORT_READ_RATE_LIMIT_PER_MIN));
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
            "Too many share management requests. Please wait a moment and try again.",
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
        operation: "reports.share",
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

  const parsedBody = manageReportShareRequestSchema.safeParse(body);
  if (!parsedBody.success) {
    const firstMessage =
      parsedBody.error.issues[0]?.message ??
      "Invalid share management request.";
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
          message: "Report storage is not configured on this server.",
        },
      },
      { status: 503, headers: PRIVATE_REPORT_RESPONSE_HEADERS }
    );
  }

  const parsedId = reportIdSchema.safeParse(reportId);
  if (!parsedId.success) {
    return NextResponse.json(
      {
        error: {
          code: "NOT_FOUND",
          message: "Report not found or access denied.",
        },
      },
      { status: 404, headers: PRIVATE_REPORT_RESPONSE_HEADERS }
    );
  }

  try {
    const row = await repository.findById(parsedId.data);
    if (
      !row ||
      !verifyReportToken(parsedBody.data.managementToken, row.management_token_hash)
    ) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Report not found or access denied.",
          },
        },
        { status: 404, headers: PRIVATE_REPORT_RESPONSE_HEADERS }
      );
    }

    const nowIso = (deps.now ?? (() => new Date()))().toISOString();

    if (parsedBody.data.action === "revoke") {
      const updated = await repository.revokeShareLink({
        reportId: row.id,
        revokedAt: nowIso,
      });
      if (!updated) {
        return NextResponse.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "Report not found or access denied.",
            },
          },
          { status: 404, headers: PRIVATE_REPORT_RESPONSE_HEADERS }
        );
      }

      const payload: ManageReportShareResponse = {
        reportId: row.id,
        action: "revoke",
        revokedAt: nowIso,
        rotatedAt: row.share_rotated_at,
        shareUrl: null,
        sharePath: null,
      };
      return NextResponse.json(payload, {
        status: 200,
        headers: PRIVATE_REPORT_RESPONSE_HEADERS,
      });
    }

    const newShareToken = generateShareToken();
    const newShareTokenHash = hashReportToken(newShareToken);
    const rotated = await repository.rotateShareLink({
      reportId: row.id,
      newShareTokenHash,
      rotatedAt: nowIso,
    });

    if (!rotated) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Report not found or access denied.",
          },
        },
        { status: 404, headers: PRIVATE_REPORT_RESPONSE_HEADERS }
      );
    }

    const origin = resolveRequestOrigin(request, trustProxyHeaders);
    const sharePath = buildPrivateReportPath(row.id, newShareToken);
    const shareUrl = buildPrivateReportUrl(row.id, newShareToken, origin);

    const payload: ManageReportShareResponse = {
      reportId: row.id,
      action: "rotate",
      revokedAt: null,
      rotatedAt: nowIso,
      shareUrl,
      sharePath,
    };
    return NextResponse.json(payload, {
      status: 200,
      headers: PRIVATE_REPORT_RESPONSE_HEADERS,
    });
  } catch (err) {
    if (!(err instanceof ReportPersistenceError)) {
      logSafePersistenceError({
        operation: "reports.share",
        code: "UNEXPECTED_ERROR",
        status: 500,
      });
    }
    return NextResponse.json(
      {
        error: {
          code: "PERSISTENCE_FAILED",
          message: "Unable to update report share link right now.",
        },
      },
      { status: 500, headers: PRIVATE_REPORT_RESPONSE_HEADERS }
    );
  }
}
