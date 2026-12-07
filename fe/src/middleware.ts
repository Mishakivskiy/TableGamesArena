import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { updateSession } from "@/shared/api/supabase-middleware";
import {
  SITE_GATE_COOKIE,
  SITE_GATE_PATH,
  siteGateCookieValue,
  sitePasswordConfigured,
} from "@/shared/auth/siteGate";

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Supabase may fall back to Site URL root with ?code= — never drop the PKCE code.
  if (searchParams.get("code") && pathname !== "/auth/callback") {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }

  const gateExempt =
    pathname === SITE_GATE_PATH ||
    pathname.startsWith("/api/gate") ||
    pathname.startsWith("/auth/callback") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/games/elias/packs/") ||
    pathname.startsWith("/games/elias/pwa/") ||
    pathname === "/games/elias/sw.js";

  if (sitePasswordConfigured() && !gateExempt) {
    const cookie = request.cookies.get(SITE_GATE_COOKIE)?.value;
    if (cookie !== siteGateCookieValue()) {
      const url = request.nextUrl.clone();
      url.pathname = SITE_GATE_PATH;
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|images/|sounds/|games/elias/packs/|games/elias/pwa/|games/elias/sw\\.js).*)",
  ],
};
