import { createServiceClient, type SupabaseEnv } from '../supabase/client.js';
import { AppError } from '../../shared/errors/index.js';

export type VerifiedUser = { id: string };

/**
 * Resolve the signed-in user from a Supabase access token.
 * Returns null when auth env is not configured (local unit tests / no secrets).
 */
export async function verifyAccessToken(
  env: SupabaseEnv,
  accessToken: string | null,
): Promise<VerifiedUser | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  if (!accessToken) {
    throw AppError.unauthorized('Missing access token');
  }

  const supabase = createServiceClient(env);
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data.user?.id) {
    throw AppError.unauthorized('Invalid or expired access token');
  }
  return { id: data.user.id };
}
