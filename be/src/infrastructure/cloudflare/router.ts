import {
  generateRoomCode,
  isValidDeviceId,
  isValidRoomCode,
  normalizeRoomCode,
} from '../../games/elias-party/lobby.js';
import {
  ELIAS_PARTY_ACTION_HEADER,
  ELIAS_PARTY_CODE_HEADER,
  ELIAS_PARTY_DEVICE_HEADER,
} from '../../games/elias-party/protocol.js';
import { createDefaultRegistry } from '../../game-runtime/registry/default.js';
import {
  isOriginAllowed,
  parseAllowedOrigins,
  preflightResponse,
  withCors,
} from '../../security/middleware/cors.js';
import { AppError, toErrorBody } from '../../shared/errors/index.js';
import {
  ROOM_ACTION_HEADER,
  ROOM_ID_HEADER,
  ROOM_PLAYER_ID_HEADER,
} from '../../realtime/websocket/protocol.js';
import { UuidSchema } from '../../shared/types/ids.js';
import { verifyAccessToken } from '../auth/verifyAccessToken.js';
import { createLogger } from '../logging/index.js';
import { createServiceClient } from '../supabase/client.js';
import type { Env } from './env.js';
import { json } from './http.js';

const SERVICE = 'tablegamesarena-api';

const registry = createDefaultRegistry();
const log = createLogger({ service: SERVICE });

const ROOM_WS_PATH = /^\/rooms\/([^/]+)\/ws$/;
const ROOM_INIT_PATH = /^\/rooms\/([^/]+)\/init$/;
const ROOM_STATUS_PATH = /^\/rooms\/([^/]+)\/status$/;

const ELIAS_PARTY_CREATE = '/elias-party';
const ELIAS_PARTY_WS_PATH = /^\/elias-party\/([^/]+)\/ws$/;
const ELIAS_PARTY_STATUS_PATH = /^\/elias-party\/([^/]+)\/status$/;

async function route(request: Request, env: Env, allowedOrigins: string[]): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === 'GET' && url.pathname === '/health') {
    return json({ ok: true, service: SERVICE });
  }

  if (request.method === 'GET' && url.pathname === '/games') {
    return json({ games: registry.list() });
  }

  // --- Elias multi-phone party (deviceId seats, no Supabase auth) ------------
  if (request.method === 'POST' && url.pathname === ELIAS_PARTY_CREATE) {
    return createEliasParty(request, env);
  }

  const eliasStatus = ELIAS_PARTY_STATUS_PATH.exec(url.pathname);
  if (eliasStatus && request.method === 'GET') {
    const code = normalizeRoomCode(decodeURIComponent(eliasStatus[1]!));
    if (!isValidRoomCode(code)) throw AppError.badRequest('Invalid party code');
    const stub = env.ELIAS_PARTY.get(env.ELIAS_PARTY.idFromName(code));
    const forwarded = new Request(request.url, { method: 'GET' });
    forwarded.headers.set(ELIAS_PARTY_CODE_HEADER, code);
    forwarded.headers.set(ELIAS_PARTY_ACTION_HEADER, 'status');
    return stub.fetch(forwarded);
  }

  const eliasWs = ELIAS_PARTY_WS_PATH.exec(url.pathname);
  if (eliasWs && request.method === 'GET') {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      throw AppError.upgradeRequired('Expected WebSocket upgrade');
    }
    const origin = request.headers.get('origin');
    if (origin !== null && !isOriginAllowed(origin, allowedOrigins)) {
      throw AppError.forbidden('Origin not allowed');
    }
    const code = normalizeRoomCode(decodeURIComponent(eliasWs[1]!));
    if (!isValidRoomCode(code)) throw AppError.badRequest('Invalid party code');
    const deviceId = url.searchParams.get('deviceId');
    if (!deviceId || !isValidDeviceId(deviceId)) {
      throw AppError.badRequest('Missing or invalid deviceId');
    }
    const stub = env.ELIAS_PARTY.get(env.ELIAS_PARTY.idFromName(code));
    const forwarded = new Request(request);
    forwarded.headers.set(ELIAS_PARTY_CODE_HEADER, code);
    forwarded.headers.set(ELIAS_PARTY_DEVICE_HEADER, deviceId);
    return stub.fetch(forwarded);
  }

  const initMatch = ROOM_INIT_PATH.exec(url.pathname);
  if (initMatch && request.method === 'POST') {
    const roomId = UuidSchema.safeParse(decodeURIComponent(initMatch[1]!));
    if (!roomId.success) throw AppError.badRequest('Invalid room id');

    // Buffer body before any await — streaming forward after auth can yield
    // empty/locked body and surface as browser "Failed to fetch".
    const rawBody = await request.arrayBuffer();

    const authHeader = request.headers.get('authorization');
    const bearer =
      authHeader?.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : null;
    const verified = await verifyAccessToken(env, bearer);
    if (verified) {
      await assertRoomHost(env, roomId.data, verified.id);
    } else if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
      throw AppError.unauthorized('Missing access token');
    }

    const stub = env.ROOM.get(env.ROOM.idFromName(roomId.data));
    const headers = new Headers(request.headers);
    headers.set(ROOM_ID_HEADER, roomId.data);
    headers.set(ROOM_ACTION_HEADER, 'init');
    if (verified) headers.set(ROOM_PLAYER_ID_HEADER, verified.id);
    const forwarded = new Request(request.url, {
      method: 'POST',
      headers,
      body: rawBody,
    });
    return stub.fetch(forwarded);
  }

  const statusMatch = ROOM_STATUS_PATH.exec(url.pathname);
  if (statusMatch && request.method === 'GET') {
    const roomId = UuidSchema.safeParse(decodeURIComponent(statusMatch[1]!));
    if (!roomId.success) throw AppError.badRequest('Invalid room id');
    const stub = env.ROOM.get(env.ROOM.idFromName(roomId.data));
    const forwarded = new Request(request.url, { method: 'GET' });
    forwarded.headers.set(ROOM_ID_HEADER, roomId.data);
    forwarded.headers.set(ROOM_ACTION_HEADER, 'status');
    return stub.fetch(forwarded);
  }

  const wsMatch = ROOM_WS_PATH.exec(url.pathname);
  if (wsMatch && request.method === 'GET') {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      throw AppError.upgradeRequired('Expected WebSocket upgrade');
    }
    const origin = request.headers.get('origin');
    if (origin !== null && !isOriginAllowed(origin, allowedOrigins)) {
      throw AppError.forbidden('Origin not allowed');
    }
    const roomId = UuidSchema.safeParse(decodeURIComponent(wsMatch[1]!));
    if (!roomId.success) throw AppError.badRequest('Invalid room id');

    const accessToken = url.searchParams.get('access_token');
    const queryPlayerId = url.searchParams.get('playerId');
    const verified = await verifyAccessToken(env, accessToken);
    const playerId = verified?.id ?? queryPlayerId;
    if (!playerId) {
      throw AppError.badRequest(
        verified === null && !accessToken
          ? 'Missing access_token (or playerId when auth is unconfigured)'
          : 'Missing player identity',
      );
    }
    if (verified && queryPlayerId && queryPlayerId !== verified.id) {
      throw AppError.forbidden('playerId does not match access token');
    }

    const stub = env.ROOM.get(env.ROOM.idFromName(roomId.data));
    const forwarded = new Request(request);
    forwarded.headers.set(ROOM_ID_HEADER, roomId.data);
    forwarded.headers.set(ROOM_PLAYER_ID_HEADER, playerId);
    return stub.fetch(forwarded);
  }

  throw AppError.notFound();
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);

  if (request.method === 'OPTIONS') return preflightResponse(request, allowedOrigins);

  let response: Response;
  try {
    response = await route(request, env, allowedOrigins);
  } catch (err) {
    if (!(err instanceof AppError)) log.error('unhandled error', { err: String(err) });
    const { status, body } = toErrorBody(err);
    response = json(body, { status });
  }

  return response.status === 101 ? response : withCors(request, response, allowedOrigins);
}

async function createEliasParty(request: Request, env: Env): Promise<Response> {
  let body: { deviceId?: string; name?: string };
  try {
    body = (await request.json()) as { deviceId?: string; name?: string };
  } catch {
    throw AppError.badRequest('Invalid JSON');
  }
  const deviceId = String(body.deviceId ?? '');
  const name = String(body.name ?? '');
  if (!isValidDeviceId(deviceId)) {
    throw AppError.badRequest('DEVICE_INVALID');
  }
  if (!name.trim()) throw AppError.badRequest('NAME_REQUIRED');

  // Pick a free code (DO empty = free). Rare collision → retry.
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateRoomCode();
    const stub = env.ELIAS_PARTY.get(env.ELIAS_PARTY.idFromName(code));
    const statusReq = new Request('https://party/status', { method: 'GET' });
    statusReq.headers.set(ELIAS_PARTY_CODE_HEADER, code);
    statusReq.headers.set(ELIAS_PARTY_ACTION_HEADER, 'status');
    const statusRes = await stub.fetch(statusReq);
    const status = (await statusRes.json()) as { ready?: boolean };
    if (status.ready) continue;

    const createReq = new Request('https://party/create', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceId, name }),
    });
    createReq.headers.set(ELIAS_PARTY_CODE_HEADER, code);
    createReq.headers.set(ELIAS_PARTY_ACTION_HEADER, 'create');
    const created = await stub.fetch(createReq);
    if (!created.ok) {
      const errBody = (await created.json().catch(() => null)) as {
        errorMessage?: string;
      } | null;
      throw AppError.badRequest(errBody?.errorMessage ?? 'Create failed');
    }
    const payload = (await created.json()) as {
      lobby: { code: string; hostDeviceId: string; seats: unknown[] };
    };
    return json({ ok: true, code, lobby: payload.lobby });
  }

  throw AppError.misconfigured('Could not allocate a free party code');
}

async function assertRoomHost(
  env: Env,
  roomId: string,
  userId: string,
): Promise<void> {
  const supabase = createServiceClient(env);
  const { data, error } = await supabase
    .from('rooms')
    .select('host_id')
    .eq('id', roomId)
    .maybeSingle();
  if (error) {
    throw AppError.misconfigured(`Room lookup failed: ${error.message}`);
  }
  if (!data) throw AppError.notFound('Room not found');
  if (data.host_id !== userId) {
    throw AppError.forbidden('Only the room host may init the game engine');
  }
}
