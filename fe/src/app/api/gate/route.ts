import { NextResponse } from "next/server";
import {
  SITE_GATE_COOKIE,
  siteGateCookieValue,
  sitePasswordConfigured,
  sitePasswordMatches,
} from "@/shared/auth/siteGate";

export async function POST(request: Request) {
  if (!sitePasswordConfigured()) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  let body: { password?: string };
  try {
    body = (await request.json()) as { password?: string };
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const password = body.password ?? "";
  if (!sitePasswordMatches(password)) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SITE_GATE_COOKIE, siteGateCookieValue(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
