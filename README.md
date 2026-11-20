# Table Games Arena

Online table games with friends. The first game is **Tiny Towns**: a 4×4 town, shared resources, and building patterns.

The app is two processes plus Supabase:

- **Frontend** (`fe/`) — Next.js UI: login, lobby, rooms, the board.
- **Backend** (`be/`) — Cloudflare Worker and one Durable Object per room. Game rules and the live WebSocket session live here.
- **Supabase** — Google login, profiles, and room membership. It does not run the game.

## Run locally

You need Node.js 20+, a Supabase project, and the [Supabase](https://supabase.com/docs/guides/cli) and [Wrangler](https://developers.cloudflare.com/workers/wrangler/) CLIs.

```bash
cp .env.example .env
# fill Supabase URL, publishable key, and service-role key
```

Apply the SQL in `be/supabase/migrations/` to that project (Supabase CLI `db push`, or paste the files in the SQL editor). In Supabase Auth, allow `http://localhost:3000/auth/callback` and turn on the Google provider.

Then, in two terminals:

```bash
cd be && npm install && npm run dev    # http://localhost:8787
cd fe && npm install && npm run dev    # http://localhost:3000
```

`be` reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the root `.env` and writes `be/.dev.vars` before start. The frontend reads the root `.env` as well. Leave `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_WS_URL` on `localhost:8787`.

Open `http://localhost:3000`, sign in, create a room, and start a game.

`SITE_PASSWORD` in `.env` is optional. Empty means the local site gate is off.

## Where the code is

| Path | What it is |
| --- | --- |
| `fe/src/app/` | Pages: home, login, lobby, profile, room |
| `fe/src/platform/` | Auth, lobby, and room membership UI |
| `fe/src/games/tiny-towns/` | Board, patterns, and the game WebSocket client |
| `fe/src/shared/` | Supabase clients, i18n, header |
| `be/src/games/tiny-towns/engine/` | Rules: place, build, phases, scoring |
| `be/src/games/tiny-towns/catalog/` | Building and monument cards |
| `be/src/infrastructure/cloudflare/` | Worker router and the room Durable Object |
| `be/src/game-runtime/` | Command and view contracts shared by games |
| `be/supabase/migrations/` | Profiles, rooms, and start-game SQL |
| `be/tests/unit/` | Engine and router tests |

## Checks

```bash
cd be && npm test && npm run typecheck
cd fe && npm run typecheck
```

## Secrets

Do not commit `.env`, `be/.dev.vars`, or `*.private.toml`. The service-role key and `SITE_PASSWORD` stay on the machine (or as Worker secrets). The publishable Supabase key is the only key the browser should see.
