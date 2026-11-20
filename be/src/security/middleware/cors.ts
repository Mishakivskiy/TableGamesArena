const DEFAULT_ALLOWED_ORIGINS = ['http://localhost:3000'];

export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return DEFAULT_ALLOWED_ORIGINS;
  const list = raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return list.length > 0 ? list : DEFAULT_ALLOWED_ORIGINS;
}

export function isOriginAllowed(origin: string | null, allowed: string[]): boolean {
  return origin !== null && allowed.includes(origin);
}

function corsHeaders(origin: string | null, allowed: string[]): Headers {
  const h = new Headers({ vary: 'Origin' });
  if (isOriginAllowed(origin, allowed)) {
    h.set('access-control-allow-origin', origin!);
    h.set('access-control-allow-methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    h.set('access-control-allow-headers', 'authorization, content-type');
    h.set('access-control-max-age', '600');
  }
  return h;
}

export function preflightResponse(request: Request, allowed: string[]): Response {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request.headers.get('origin'), allowed),
  });
}

/** Adds CORS headers to a (non-WebSocket) response. */
export function withCors(request: Request, response: Response, allowed: string[]): Response {
  const out = new Response(response.body, response);
  for (const [k, v] of corsHeaders(request.headers.get('origin'), allowed)) {
    if (k === 'vary') out.headers.append(k, v);
    else out.headers.set(k, v);
  }
  return out;
}
