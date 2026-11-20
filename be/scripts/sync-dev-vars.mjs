// Generates be/.dev.vars from the monorepo root .env (single source of truth for local secrets).
// No-op when the root .env is missing, so `npm run dev` still works with a hand-written .dev.vars.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const beDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rootEnv = resolve(beDir, '..', '.env');
const target = resolve(beDir, '.dev.vars');
const KEYS = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];

if (!existsSync(rootEnv)) {
  console.log('[dev:vars] root .env not found; leaving be/.dev.vars untouched');
  process.exit(0);
}

const parsed = new Map();
for (const line of readFileSync(rootEnv, 'utf8').split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
  if (m) parsed.set(m[1], m[2]);
}

const lines = KEYS.filter((k) => parsed.get(k)).map((k) => `${k}=${parsed.get(k)}`);
if (lines.length === 0) {
  console.log('[dev:vars] no Worker vars set in root .env; leaving be/.dev.vars untouched');
  process.exit(0);
}
writeFileSync(target, `${lines.join('\n')}\n`);
console.log(`[dev:vars] wrote be/.dev.vars (${lines.length} vars)`);
