import { NextResponse } from "next/server";
import {
  FixedWindowRateLimiter,
  resolveClientIp,
} from "@/lib/ai/rate-limit";
import { analyzeWorkloadPortfolio } from "@/lib/cost-engine/analyze-workloads";
import {
  analyzeWorkloadRequestSchema,
  type ValidatedCostCalculationOptionsInput,
} from "@/lib/cost-engine/schemas";
import { getRuntimeGuardEnv } from "@/lib/env";
import { getUnconfiguredEnterpriseEntitlement } from "@/lib/model-selection";
import {
  ASSUMED_COMMITTED_CAPACITY_DISCOUNT_RATE,
  type CostCalculationOptions,
} from "@/types/cost-engine";
import {
  COST_ENGINE_VERSION,
  MODEL_CATALOG_VERIFIED_DATE,
  REPORT_SCHEMA_VERSION,
  type AnalyzeWorkloadResponse,
} from "@/types/report";

const DEFAULT_ANALYZE_RATE_LIMIT_PER_MIN = 20;
const defaultAnalyzeRateLimiter = new FixedWindowRateLimiter(
  DEFAULT_ANALYZE_RATE_LIMIT_PER_MIN
);

export interface AnalyzeWorkloadRouteDependencies {
  rateLimiter?: FixedWindowRateLimiter;
  trustProxyHeaders?: boolean;
  now?: () => Date;
  nodeEnv?: string;
  analyzePortfolio?: typeof analyzeWorkloadPortfolio;
}

export function getServerUtcDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export interface AuthoritativeCalculationContext {
  serverAsOfDate: string;
  serverOptions: CostCalculationOptions;
  clientAsOfDateIgnored: boolean;
  clientEnterpriseOverrideIgnored: boolean;
}

/**
 * Normalizes validated client calculation options on the server, enforcing
 * authoritative UTC `asOfDate`, fail-closed enterprise entitlement, and the
 * assumed 20% committed-capacity discount rate.
 */
export function buildAuthoritativeCalculationOptions(params: {
  clientOptions?: ValidatedCostCalculationOptionsInput;
  now?: Date;
  nodeEnv?: string;
}): AuthoritativeCalculationContext {
  const nowDate = params.now ?? new Date();
  const serverAsOfDate = getServerUtcDate(nowDate);
  const clientOptions = params.clientOptions;

  const clientAsOfDateIgnored = Boolean(
    clientOptions?.asOfDate && clientOptions.asOfDate !== serverAsOfDate
  );
  const clientEnterpriseOverrideIgnored = Boolean(
    clientOptions?.enterpriseAccess?.hasAccess ||
      clientOptions?.enterpriseAccess?.verifiedEntitlement
  );

  const serverOptions: CostCalculationOptions = {
    asOfDate: serverAsOfDate,
    nodeEnv: params.nodeEnv ?? process.env.NODE_ENV,
    allowPreviewModels: Boolean(clientOptions?.allowPreviewModels),
    enterpriseAccess: {
      enabled: Boolean(clientOptions?.enterpriseAccess?.enabled),
      verifiedEntitlement: getUnconfiguredEnterpriseEntitlement(),
    },
    cacheAssumptions: clientOptions?.cacheAssumptions,
    routing: clientOptions?.routing,
    committedCapacity: clientOptions?.committedCapacity
      ? {
          enabled: Boolean(clientOptions.committedCapacity.enabled),
          discountRate: ASSUMED_COMMITTED_CAPACITY_DISCOUNT_RATE,
        }
      : undefined,
  };

  return {
    serverAsOfDate,
    serverOptions,
    clientAsOfDateIgnored,
    clientEnterpriseOverrideIgnored,
  };
}

/**
 * Server-side boundary for deterministic workload cost analysis.
 * Validates workloads and options, rejects invalid numbers/dates, strips any
 * client-supplied enterprise entitlement proofs, and injects the server UTC `asOfDate`.
 */
export async function handleAnalyzeWorkloadPost(
  request: Request,
  deps: AnalyzeWorkloadRouteDependencies = {}
): Promise<NextResponse> {
  const env = getRuntimeGuardEnv();
  const rateLimiter = deps.rateLimiter ?? defaultAnalyzeRateLimiter;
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
            "Too many workload analysis requests. Please wait a moment and try again.",
        },
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateCheck.retryAfterSeconds),
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_REQUEST",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400 }
    );
  }

  const parsed = analyzeWorkloadRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstMessage =
      parsed.error.issues[0]?.message ??
      "Invalid workload analysis request payload.";
    return NextResponse.json(
      {
        error: {
          code: "INVALID_REQUEST",
          message: firstMessage,
        },
      },
      { status: 400 }
    );
  }

  const {
    serverAsOfDate,
    serverOptions,
    clientAsOfDateIgnored,
    clientEnterpriseOverrideIgnored,
  } = buildAuthoritativeCalculationOptions({
    clientOptions: parsed.data.options,
    now: (deps.now ?? (() => new Date()))(),
    nodeEnv: deps.nodeEnv,
  });

  try {
    const runPortfolio = deps.analyzePortfolio ?? analyzeWorkloadPortfolio;
    const summary = runPortfolio(parsed.data.workloads, serverOptions);

    const payload: AnalyzeWorkloadResponse = {
      summary,
      meta: {
        asOfDate: serverAsOfDate,
        catalogVerifiedDate: MODEL_CATALOG_VERIFIED_DATE,
        schemaVersion: REPORT_SCHEMA_VERSION,
        calculationEngineVersion: COST_ENGINE_VERSION,
        enterpriseAccessVerified: false,
        clientAsOfDateIgnored,
        clientEnterpriseOverrideIgnored,
      },
    };

    return NextResponse.json(payload, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "ANALYSIS_FAILED",
          message:
            "Unable to compute cost optimization analysis right now. Please try again.",
        },
      },
      { status: 500 }
    );
  }
}
