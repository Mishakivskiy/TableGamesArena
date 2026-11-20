import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../../shared/errors/index.js';

export interface SupabaseEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

/**
 * Service-role (RLS-bypassing) client. Server-side only: Worker / Durable Object.
 * Never forward this client or its key to the FE. Call per request; it holds no session.
 */
export function createServiceClient(env: SupabaseEnv): SupabaseClient {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw AppError.misconfigured('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
