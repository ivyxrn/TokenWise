import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServerConfig, type AppEnv } from "@/lib/env";

/**
 * Creates a server-only Supabase admin client using `SUPABASE_SERVICE_ROLE_KEY`.
 * Returns `null` when Supabase credentials are not configured so callers can
 * surface clean 503 unavailability states without leaking secrets or crashing builds.
 */
export function createSupabaseAdminClient(
  env?: AppEnv
): SupabaseClient | null {
  const config = getSupabaseServerConfig(env);
  if (!config) {
    return null;
  }

  return createClient(config.url, config.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
