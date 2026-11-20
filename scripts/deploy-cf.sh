#!/usr/bin/env bash
# Deploy BE + FE to Cloudflare Workers (Free). Requires `wrangler login` first.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ ! -f .env ]]; then
  echo "Missing root .env — copy from .env.example first."
  exit 1
fi

# shellcheck disable=SC1091
set -a && source .env && set +a

echo "==> Checking Cloudflare auth"
(cd be && npx wrangler whoami)

echo "==> Deploying API Worker (tablegamesarena-api)"
(
  cd be
  echo "$SUPABASE_URL" | npx wrangler secret put SUPABASE_URL
  echo "$SUPABASE_SERVICE_ROLE_KEY" | npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
  npm run deploy
)

API_HOST="$(cd be && npx wrangler deployments list 2>/dev/null | head -5 || true)"
echo "API deploy done. Note workers.dev URL from wrangler output above."
echo "Set NEXT_PUBLIC_API_URL / NEXT_PUBLIC_WS_URL, update ALLOWED_ORIGINS, then:"
echo "  cd fe && npm run deploy"
echo "  cd fe && echo \"\$SITE_PASSWORD\" | npx wrangler secret put SITE_PASSWORD"
