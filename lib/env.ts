import { z } from "zod";

export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
export const DEFAULT_RATE_LIMIT_PER_MIN = 5;
export const DEFAULT_DAILY_REQUEST_LIMIT = 50;
export const DEFAULT_DAILY_BUDGET_CENTS = 500;
export const DEFAULT_REPORT_CREATE_RATE_LIMIT_PER_MIN = 10;
export const DEFAULT_REPORT_READ_RATE_LIMIT_PER_MIN = 30;

function optionalPositiveInt(fallback: number) {
  return z
    .string()
    .optional()
    .transform((val) => {
      if (!val) return fallback;
      const parsed = Number.parseInt(val, 10);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
    });
}

function isSupabaseRootProjectUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const normalizedPath = parsed.pathname.replace(/\/+$/, "");
    return normalizedPath === "" && parsed.search === "" && parsed.hash === "";
  } catch {
    return false;
  }
}

export const supabaseRootUrlSchema = z
  .string()
  .url("SUPABASE_URL must be a valid URL.")
  .refine(isSupabaseRootProjectUrl, {
    message:
      "SUPABASE_URL must be the root Supabase project URL (for example https://your-project-ref.supabase.co), without /rest/v1/ or query parameters.",
  });

/**
 * Schema for server and public environment variables.
 * Kept optional at initialization time so client builds and unit tests
 * succeed even when external credentials are not configured.
 */
export const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: supabaseRootUrlSchema.optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  SUPABASE_URL: supabaseRootUrlSchema.optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).default(DEFAULT_GEMINI_MODEL),
  AI_INTAKE_RATE_LIMIT_PER_MIN: optionalPositiveInt(DEFAULT_RATE_LIMIT_PER_MIN),
  AI_INTAKE_DAILY_LIMIT: optionalPositiveInt(DEFAULT_DAILY_REQUEST_LIMIT),
  AI_INTAKE_DAILY_BUDGET_CENTS: optionalPositiveInt(DEFAULT_DAILY_BUDGET_CENTS),
  REPORT_CREATE_RATE_LIMIT_PER_MIN: optionalPositiveInt(
    DEFAULT_REPORT_CREATE_RATE_LIMIT_PER_MIN
  ),
  REPORT_READ_RATE_LIMIT_PER_MIN: optionalPositiveInt(
    DEFAULT_REPORT_READ_RATE_LIMIT_PER_MIN
  ),
  TRUSTED_PROXY_HEADERS: z
    .string()
    .optional()
    .transform((val) => val === "true"),
});

export const runtimeGuardEnvSchema = envSchema.omit({
  NEXT_PUBLIC_SUPABASE_URL: true,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: true,
  SUPABASE_URL: true,
  SUPABASE_SERVICE_ROLE_KEY: true,
});

export type RuntimeGuardEnv = z.infer<typeof runtimeGuardEnvSchema>;

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): AppEnv {
  const normalized = {
    NEXT_PUBLIC_SUPABASE_URL: source.NEXT_PUBLIC_SUPABASE_URL || undefined,
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      source.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined,
    SUPABASE_URL: source.SUPABASE_URL || undefined,
    SUPABASE_SERVICE_ROLE_KEY: source.SUPABASE_SERVICE_ROLE_KEY || undefined,
    GEMINI_API_KEY: source.GEMINI_API_KEY || undefined,
    GEMINI_MODEL: source.GEMINI_MODEL || undefined,
    AI_INTAKE_RATE_LIMIT_PER_MIN:
      source.AI_INTAKE_RATE_LIMIT_PER_MIN || undefined,
    AI_INTAKE_DAILY_LIMIT: source.AI_INTAKE_DAILY_LIMIT || undefined,
    AI_INTAKE_DAILY_BUDGET_CENTS:
      source.AI_INTAKE_DAILY_BUDGET_CENTS || undefined,
    REPORT_CREATE_RATE_LIMIT_PER_MIN:
      source.REPORT_CREATE_RATE_LIMIT_PER_MIN || undefined,
    REPORT_READ_RATE_LIMIT_PER_MIN:
      source.REPORT_READ_RATE_LIMIT_PER_MIN || undefined,
    TRUSTED_PROXY_HEADERS: source.TRUSTED_PROXY_HEADERS || undefined,
  };

  return envSchema.parse(normalized);
}

export function getServerEnv(): AppEnv {
  return parseEnv(process.env);
}

/**
 * Parses non-Supabase server settings (Gemini intake & proxy rate-limit flags)
 * so AI intake and deterministic analysis remain available even if Supabase
 * environment variables are misconfigured.
 */
export function getRuntimeGuardEnv(
  source: Record<string, string | undefined> = process.env
): RuntimeGuardEnv {
  return runtimeGuardEnvSchema.parse({
    GEMINI_API_KEY: source.GEMINI_API_KEY || undefined,
    GEMINI_MODEL: source.GEMINI_MODEL || undefined,
    AI_INTAKE_RATE_LIMIT_PER_MIN:
      source.AI_INTAKE_RATE_LIMIT_PER_MIN || undefined,
    AI_INTAKE_DAILY_LIMIT: source.AI_INTAKE_DAILY_LIMIT || undefined,
    AI_INTAKE_DAILY_BUDGET_CENTS:
      source.AI_INTAKE_DAILY_BUDGET_CENTS || undefined,
    REPORT_CREATE_RATE_LIMIT_PER_MIN:
      source.REPORT_CREATE_RATE_LIMIT_PER_MIN || undefined,
    REPORT_READ_RATE_LIMIT_PER_MIN:
      source.REPORT_READ_RATE_LIMIT_PER_MIN || undefined,
    TRUSTED_PROXY_HEADERS: source.TRUSTED_PROXY_HEADERS || undefined,
  });
}

export interface SupabaseServerConfig {
  url: string;
  serviceRoleKey: string;
}

/**
 * Resolves server-only Supabase admin credentials.
 * Returns null if Supabase persistence has not been configured yet.
 */
export function getSupabaseServerConfig(
  env: AppEnv = getServerEnv()
): SupabaseServerConfig | null {
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    return null;
  }

  return { url, serviceRoleKey };
}
