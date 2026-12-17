import { z } from "zod";

/**
 * Schema for future environment variables.
 * Kept optional at initialization time so local builds succeed before
 * Supabase and Gemini integrations are wired up.
 */
export const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): AppEnv {
  const normalized = {
    NEXT_PUBLIC_SUPABASE_URL: source.NEXT_PUBLIC_SUPABASE_URL || undefined,
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      source.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined,
    GEMINI_API_KEY: source.GEMINI_API_KEY || undefined,
  };

  return envSchema.parse(normalized);
}
