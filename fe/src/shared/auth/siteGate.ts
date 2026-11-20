/** Shared friends-only site password (Cloudflare Worker secret / .env). */
export const SITE_GATE_COOKIE = "tga_site_ok";
export const SITE_GATE_PATH = "/gate";

export function sitePasswordConfigured(): boolean {
  return Boolean(process.env.SITE_PASSWORD?.trim());
}

export function sitePasswordMatches(candidate: string): boolean {
  const expected = process.env.SITE_PASSWORD?.trim() ?? "";
  if (!expected) return true;
  return candidate === expected;
}

/** Cookie value is a stable opaque token derived from the password (not the password itself). */
export function siteGateCookieValue(): string {
  const password = process.env.SITE_PASSWORD?.trim() ?? "";
  // Simple non-crypto marker for private beta; rotate by changing SITE_PASSWORD.
  let hash = 0;
  for (let i = 0; i < password.length; i += 1) {
    hash = (hash * 31 + password.charCodeAt(i)) >>> 0;
  }
  return `ok_${hash.toString(16)}`;
}
