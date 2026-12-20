import { NextResponse } from "next/server";
import { parseWorkloadRequestSchema } from "@/features/workload/extraction-schemas";
import {
  createBudgetGuard,
  type DailyBudgetGuard,
} from "@/lib/ai/budget-guard";
import {
  WorkloadParseError,
  extractWorkloadsFromDescription,
  type ExtractWorkloadsOptions,
} from "@/lib/ai/gemini-workload-parser";
import {
  FixedWindowRateLimiter,
  resolveClientIp,
} from "@/lib/ai/rate-limit";
import { getRuntimeGuardEnv } from "@/lib/env";

const initialEnv = getRuntimeGuardEnv();
const defaultRateLimiter = new FixedWindowRateLimiter(
  initialEnv.AI_INTAKE_RATE_LIMIT_PER_MIN
);
const defaultBudgetGuard = createBudgetGuard({
  nodeEnv: process.env.NODE_ENV,
  dailyLimit: initialEnv.AI_INTAKE_DAILY_LIMIT,
});

export interface ParseRouteDependencies {
  rateLimiter?: FixedWindowRateLimiter;
  budgetGuard?: DailyBudgetGuard;
  trustProxyHeaders?: boolean;
  extractOptions?: ExtractWorkloadsOptions;
}

export async function handleParseWorkloadPost(
  request: Request,
  deps: ParseRouteDependencies = {}
): Promise<NextResponse> {
  const env = getRuntimeGuardEnv();
  const rateLimiter = deps.rateLimiter ?? defaultRateLimiter;
  const budgetGuard = deps.budgetGuard ?? defaultBudgetGuard;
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
            "Too many AI extraction requests. Please wait a moment or configure your workload manually.",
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

  const parsedRequest = parseWorkloadRequestSchema.safeParse(body);
  if (!parsedRequest.success) {
    const firstMessage =
      parsedRequest.error.issues[0]?.message ??
      "Invalid workload description.";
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

  const budgetCheck = await budgetGuard.checkAndReserve();
  if (!budgetCheck.allowed) {
    const isUnconfigured =
      budgetCheck.reason === "durable_budget_unconfigured";
    return NextResponse.json(
      {
        error: {
          code: isUnconfigured
            ? "BUDGET_GUARD_UNCONFIGURED"
            : "DAILY_LIMIT_REACHED",
          message: isUnconfigured
            ? "AI intake is temporarily unavailable until durable daily spend controls are connected. You can configure your workload manually instead."
            : "Daily AI intake request limit reached. You can configure your workload manually instead.",
        },
      },
      { status: isUnconfigured ? 503 : 429 }
    );
  }

  try {
    const result = await extractWorkloadsFromDescription(
      parsedRequest.data.description,
      {
        model: env.GEMINI_MODEL,
        ...deps.extractOptions,
      }
    );

    return NextResponse.json(
      {
        workloads: result.data.workloads,
        meta: {
          modelUsed: result.modelUsed,
          extractedAt: new Date().toISOString(),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof WorkloadParseError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.publicMessage,
          },
        },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "UPSTREAM_ERROR",
          message:
            "AI intake is temporarily unavailable. You can configure your workload manually instead.",
        },
      },
      { status: 502 }
    );
  }
}
