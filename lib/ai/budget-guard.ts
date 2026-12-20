import type { SupabaseClient } from "@supabase/supabase-js";
import { getCatalogModelById } from "@/lib/model-catalog";
import { logSafePersistenceError } from "@/lib/reports/repository";
import { createSupabaseAdminClient } from "@/lib/reports/supabase-admin";

export interface BudgetCheckResult {
  allowed: boolean;
  reason?:
    | "daily_limit_reached"
    | "durable_budget_unconfigured"
    | "durable_budget_unavailable";
  remainingRequests?: number;
  durable: boolean;
}

/**
 * Abstraction for enforcing daily AI spend / request caps.
 * Production deployments back this interface with an atomic Supabase RPC
 * (`reserve_ai_daily_budget`) so limits persist across serverless instances
 * and concurrent requests cannot race past the daily ceiling.
 */
export interface DailyBudgetGuard {
  readonly isDurable: boolean;
  checkAndReserve(now?: Date): Promise<BudgetCheckResult>;
}

export const WORST_CASE_EXTRACTION_INPUT_TOKENS = 2_500;
export const WORST_CASE_EXTRACTION_OUTPUT_TOKENS = 4_096;
export const CONSERVATIVE_FALLBACK_COST_CENTS = 10;

/**
 * Computes a conservative integer USD-cent upper bound per AI workload extraction
 * request from verified catalog pricing, input char cap (4,000 chars), and
 * `max_output_tokens` (4,096). Always rounds up cleanly to >= 1 cent.
 */
export function estimateMaxGeminiRequestCostCents(modelId: string): number {
  const catalogModel = getCatalogModelById(modelId);
  const inputRate = catalogModel?.pricing.inputPerMillion;
  const outputRate = catalogModel?.pricing.outputPerMillion;

  if (
    typeof inputRate !== "number" ||
    !Number.isFinite(inputRate) ||
    typeof outputRate !== "number" ||
    !Number.isFinite(outputRate)
  ) {
    return CONSERVATIVE_FALLBACK_COST_CENTS;
  }

  const maxUsd =
    (WORST_CASE_EXTRACTION_INPUT_TOKENS / 1_000_000) * inputRate +
    (WORST_CASE_EXTRACTION_OUTPUT_TOKENS / 1_000_000) * outputRate;

  return Math.max(1, Math.ceil(maxUsd * 100));
}

export function getUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Conservative in-memory daily request counter intended strictly for local
 * development and automated testing when Supabase is not configured.
 */
export class InMemoryDevBudgetGuard implements DailyBudgetGuard {
  readonly isDurable = false;
  private readonly dailyRequestLimit: number;
  private currentDayKey = "";
  private currentCount = 0;

  constructor(dailyRequestLimit: number) {
    this.dailyRequestLimit = Math.max(1, dailyRequestLimit);
  }

  async checkAndReserve(now = new Date()): Promise<BudgetCheckResult> {
    const dayKey = getUtcDateKey(now);
    if (dayKey !== this.currentDayKey) {
      this.currentDayKey = dayKey;
      this.currentCount = 0;
    }

    if (this.currentCount >= this.dailyRequestLimit) {
      return {
        allowed: false,
        reason: "daily_limit_reached",
        remainingRequests: 0,
        durable: false,
      };
    }

    this.currentCount += 1;
    return {
      allowed: true,
      remainingRequests: this.dailyRequestLimit - this.currentCount,
      durable: false,
    };
  }
}

/**
 * Fail-closed guard used in production whenever Supabase durable spend
 * control credentials are absent or invalid.
 */
export class UnconfiguredDurableBudgetGuard implements DailyBudgetGuard {
  readonly isDurable = false;

  async checkAndReserve(): Promise<BudgetCheckResult> {
    return {
      allowed: false,
      reason: "durable_budget_unconfigured",
      durable: false,
    };
  }
}

interface ReserveRpcRow {
  allowed: boolean;
  reason: string | null;
  request_count: number;
  estimated_spend_cents: number;
}

function parseReserveRpcRow(data: unknown): ReserveRpcRow | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") {
    return null;
  }

  const candidate = row as Record<string, unknown>;
  if (
    typeof candidate.allowed !== "boolean" ||
    typeof candidate.request_count !== "number" ||
    !Number.isFinite(candidate.request_count) ||
    typeof candidate.estimated_spend_cents !== "number" ||
    !Number.isFinite(candidate.estimated_spend_cents)
  ) {
    return null;
  }

  return {
    allowed: candidate.allowed,
    reason: typeof candidate.reason === "string" ? candidate.reason : null,
    request_count: candidate.request_count,
    estimated_spend_cents: candidate.estimated_spend_cents,
  };
}

export interface SupabaseDurableBudgetGuardOptions {
  client: SupabaseClient;
  dailyRequestLimit: number;
  dailyBudgetCents: number;
  requestCostCents: number;
}

/**
 * Durable, race-free daily spend and request guard backed by the PostgreSQL
 * row-locking RPC `public.reserve_ai_daily_budget` via Supabase service-role.
 * Fails closed (`allowed: false`, `reason: "durable_budget_unavailable"`)
 * whenever Supabase is unreachable, misconfigured, or returns invalid output.
 */
export class SupabaseDurableBudgetGuard implements DailyBudgetGuard {
  readonly isDurable = true;
  private readonly client: SupabaseClient;
  private readonly dailyRequestLimit: number;
  private readonly dailyBudgetCents: number;
  private readonly requestCostCents: number;

  constructor(options: SupabaseDurableBudgetGuardOptions) {
    this.client = options.client;
    this.dailyRequestLimit = Math.max(1, options.dailyRequestLimit);
    this.dailyBudgetCents = Math.max(1, options.dailyBudgetCents);
    this.requestCostCents = Math.max(0, options.requestCostCents);
  }

  async checkAndReserve(now = new Date()): Promise<BudgetCheckResult> {
    const usageDate = getUtcDateKey(now);

    try {
      const { data, error, status } = await this.client.rpc(
        "reserve_ai_daily_budget",
        {
          p_usage_date: usageDate,
          p_max_requests: this.dailyRequestLimit,
          p_max_spend_cents: this.dailyBudgetCents,
          p_request_cost_cents: this.requestCostCents,
        }
      );

      if (error) {
        logSafePersistenceError({
          operation: "ai_budget.reserve",
          code: typeof error.code === "string" ? error.code : null,
          status: typeof status === "number" ? status : null,
        });
        return {
          allowed: false,
          reason: "durable_budget_unavailable",
          durable: true,
        };
      }

      const parsed = parseReserveRpcRow(data);
      if (!parsed) {
        logSafePersistenceError({
          operation: "ai_budget.reserve.parse",
          code: "INVALID_RPC_RESPONSE",
          status: typeof status === "number" ? status : null,
        });
        return {
          allowed: false,
          reason: "durable_budget_unavailable",
          durable: true,
        };
      }

      if (!parsed.allowed) {
        return {
          allowed: false,
          reason: "daily_limit_reached",
          remainingRequests: 0,
          durable: true,
        };
      }

      const remainingByCount = Math.max(
        0,
        this.dailyRequestLimit - parsed.request_count
      );
      const remainingBySpend =
        this.requestCostCents > 0
          ? Math.max(
              0,
              Math.floor(
                (this.dailyBudgetCents - parsed.estimated_spend_cents) /
                  this.requestCostCents
              )
            )
          : remainingByCount;

      return {
        allowed: true,
        remainingRequests: Math.min(remainingByCount, remainingBySpend),
        durable: true,
      };
    } catch {
      logSafePersistenceError({
        operation: "ai_budget.reserve",
        code: "UNEXPECTED_ERROR",
        status: null,
      });
      return {
        allowed: false,
        reason: "durable_budget_unavailable",
        durable: true,
      };
    }
  }
}

export function createBudgetGuard(options: {
  nodeEnv?: string;
  dailyLimit: number;
  dailyBudgetCents?: number;
  modelId?: string;
  durableGuard?: DailyBudgetGuard;
  supabaseClient?: SupabaseClient | null;
  resolveSupabaseFromEnv?: boolean;
}): DailyBudgetGuard {
  if (options.durableGuard) {
    return options.durableGuard;
  }

  const dailyBudgetCents = options.dailyBudgetCents ?? 500;
  const requestCostCents = estimateMaxGeminiRequestCostCents(
    options.modelId ?? "gemini-4-hydrogen"
  );

  let client: SupabaseClient | null = options.supabaseClient ?? null;
  let configInvalid = false;

  if (!client && options.resolveSupabaseFromEnv) {
    try {
      client = createSupabaseAdminClient();
    } catch {
      configInvalid = true;
      logSafePersistenceError({
        operation: "ai_budget.config",
        code: "INVALID_SUPABASE_CONFIG",
        status: 503,
      });
    }
  }

  if (client) {
    return new SupabaseDurableBudgetGuard({
      client,
      dailyRequestLimit: options.dailyLimit,
      dailyBudgetCents,
      requestCostCents,
    });
  }

  if (options.nodeEnv === "production" || configInvalid) {
    return new UnconfiguredDurableBudgetGuard();
  }

  return new InMemoryDevBudgetGuard(options.dailyLimit);
}
