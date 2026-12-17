export interface BudgetCheckResult {
  allowed: boolean;
  reason?: "daily_limit_reached" | "durable_budget_unconfigured";
  remainingRequests?: number;
  durable: boolean;
}

/**
 * Abstraction for enforcing daily AI spend / request caps.
 * Production deployments must back this interface with a durable shared store
 * (e.g. Supabase) so limits persist across serverless instances and restarts.
 */
export interface DailyBudgetGuard {
  readonly isDurable: boolean;
  checkAndReserve(now?: Date): Promise<BudgetCheckResult>;
}

function getUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Conservative in-memory daily request counter intended strictly for local
 * development and automated testing. Not durable across instances or restarts.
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
 * Fail-closed guard used in production until a durable Supabase budget ledger
 * is connected, avoiding false claims that an in-memory counter enforces a $5/day cap.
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

export function createBudgetGuard(options: {
  nodeEnv?: string;
  dailyLimit: number;
  durableGuard?: DailyBudgetGuard;
}): DailyBudgetGuard {
  if (options.durableGuard) {
    return options.durableGuard;
  }

  if (options.nodeEnv === "production") {
    return new UnconfiguredDurableBudgetGuard();
  }

  return new InMemoryDevBudgetGuard(options.dailyLimit);
}
