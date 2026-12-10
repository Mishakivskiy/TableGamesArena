/** Worker bindings. Vars: wrangler.toml [vars]. Secrets: .dev.vars locally, `wrangler secret put` when deployed. */
export interface Env {
  ROOM: DurableObjectNamespace;
  ELIAS_PARTY: DurableObjectNamespace;

  ALLOWED_ORIGINS?: string;

  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}
