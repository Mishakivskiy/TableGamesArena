import { DurableObject } from 'cloudflare:workers';
import {
  canStartPartyLobby,
  createPartyLobby,
  joinPartyLobby,
  leavePartyLobby,
  normalizePartyOptions,
  partySnapshot,
  PartyLobbyError,
  setPartyName,
  setPartyOptions,
  setPartyReady,
  setPartyTeam,
  type PartyLobby,
  type PartyOptions,
  type TeamIndex,
} from '../../games/elias-party/lobby.js';
import {
  ELIAS_PARTY_ACTION_HEADER,
  ELIAS_PARTY_CODE_HEADER,
  ELIAS_PARTY_DEVICE_HEADER,
  type PartyClientMessage,
  type PartyServerMessage,
} from '../../games/elias-party/protocol.js';
import {
  applyPartyCommand,
  isEngineError,
  projectPartyView,
  startPartyGame,
  type PartyGameSession,
  type Stroke,
} from '../../games/elias-party/startGame.js';
import { AppError, toErrorBody } from '../../shared/errors/index.js';
import type { Env } from './env.js';
import { json } from './http.js';

interface SocketAttachment {
  code: string;
  deviceId: string;
}

type Stored =
  | { mode: 'lobby'; lobby: PartyLobby }
  | { mode: 'playing'; lobby: PartyLobby; session: PartyGameSession };

const STORAGE_KEY = 'party';
const TICK_MS = 200;

/**
 * Elias multi-phone party: lobby + authoritative game (deviceId seats, no Google).
 */
export class EliasPartyDurableObject extends DurableObject<Env> {
  override async fetch(request: Request): Promise<Response> {
    const code = request.headers.get(ELIAS_PARTY_CODE_HEADER);
    if (!code) {
      return this.reject(AppError.badRequest('Missing party code'));
    }

    const action = request.headers.get(ELIAS_PARTY_ACTION_HEADER);

    if (request.method === 'POST' && action === 'create') {
      return this.handleCreate(request, code);
    }

    if (request.method === 'GET' && action === 'status') {
      const stored = await this.load();
      return json({
        ok: true,
        ready: Boolean(stored),
        mode: stored?.mode ?? null,
        seats: stored?.lobby.seats.length ?? 0,
        code: stored?.lobby.code ?? code,
      });
    }

    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      return this.reject(AppError.upgradeRequired('Expected WebSocket upgrade'));
    }

    return this.handleWs(request, code);
  }

  override async alarm(): Promise<void> {
    const stored = await this.load();
    if (!stored || stored.mode !== 'playing') return;
    const now = Date.now();
    try {
      const next = applyPartyCommand(stored.session, { type: 'tick', now });
      await this.save({ ...stored, session: next });
      this.broadcastViews(stored.lobby, next);
      if (this.needsTick(next)) {
        await this.ctx.storage.setAlarm(now + TICK_MS);
      }
    } catch {
      /* ignore tick errors */
    }
  }

  override async webSocketMessage(
    ws: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment?.deviceId) {
      this.send(ws, {
        type: 'error',
        errorCode: 'NO_ATTACHMENT',
        errorMessage: 'Socket is not bound to a device',
      });
      return;
    }

    let parsed: PartyClientMessage;
    try {
      parsed = JSON.parse(String(message)) as PartyClientMessage;
    } catch {
      this.send(ws, {
        type: 'error',
        errorCode: 'INVALID_JSON',
        errorMessage: 'Invalid JSON',
      });
      return;
    }

    try {
      if (parsed.type === 'ping') {
        this.send(ws, { type: 'pong' });
        return;
      }

      const stored = await this.load();
      if (!stored) {
        this.send(ws, {
          type: 'error',
          errorCode: 'ROOM_MISSING',
          errorMessage: 'Room not found',
        });
        return;
      }

      if (stored.mode === 'lobby') {
        await this.handleLobbyMessage(ws, stored.lobby, attachment.deviceId, parsed);
        return;
      }

      await this.handlePlayMessage(
        ws,
        stored,
        attachment.deviceId,
        parsed,
      );
    } catch (err) {
      if (err instanceof PartyLobbyError || isEngineError(err)) {
        this.send(ws, {
          type: 'error',
          errorCode: 'code' in err ? String(err.code) : 'ERROR',
          errorMessage: err instanceof Error ? err.message : 'error',
        });
        return;
      }
      this.send(ws, {
        type: 'error',
        errorCode: 'INTERNAL',
        errorMessage: 'Internal error',
      });
    }
  }

  override async webSocketClose(): Promise<void> {
    /* seats stay for reconnect */
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    try {
      ws.close(1011, 'error');
    } catch {
      /* ignore */
    }
  }

  private async handleLobbyMessage(
    ws: WebSocket,
    lobby: PartyLobby,
    deviceId: string,
    parsed: PartyClientMessage,
  ): Promise<void> {
    let next = lobby;

    switch (parsed.type) {
      case 'setName':
        next = setPartyName(next, deviceId, parsed.name);
        break;
      case 'setTeam':
        next = setPartyTeam(
          next,
          deviceId,
          parsed.teamIndex as TeamIndex | null,
        );
        break;
      case 'setReady':
        next = setPartyReady(next, deviceId, parsed.ready);
        break;
      case 'setOptions':
        next = setPartyOptions(
          next,
          deviceId,
          parsed.options as Partial<PartyOptions>,
        );
        break;
      case 'leave': {
        const left = leavePartyLobby(next, deviceId);
        if (!left) {
          await this.ctx.storage.delete(STORAGE_KEY);
          this.broadcast({ type: 'closed', reason: 'empty' });
          try {
            ws.close(1000, 'left');
          } catch {
            /* ignore */
          }
          return;
        }
        await this.save({ mode: 'lobby', lobby: left });
        this.broadcastLobby(left);
        return;
      }
      case 'start': {
        if (next.hostDeviceId !== deviceId) {
          this.send(ws, {
            type: 'error',
            errorCode: 'FORBIDDEN',
            errorMessage: 'Only host can start',
          });
          return;
        }
        if (!canStartPartyLobby(next)) {
          this.send(ws, {
            type: 'error',
            errorCode: 'LOBBY_NOT_READY',
            errorMessage: 'Lobby not ready',
          });
          return;
        }
        const session = startPartyGame(next);
        await this.save({ mode: 'playing', lobby: next, session });
        this.broadcastViews(next, session);
        if (this.needsTick(session)) {
          await this.ctx.storage.setAlarm(Date.now() + TICK_MS);
        }
        return;
      }
      default:
        this.send(ws, {
          type: 'error',
          errorCode: 'BAD_REQUEST',
          errorMessage: 'Unknown lobby message',
        });
        return;
    }

    await this.save({ mode: 'lobby', lobby: next });
    this.broadcastLobby(next);
  }

  private async handlePlayMessage(
    ws: WebSocket,
    stored: Extract<Stored, { mode: 'playing' }>,
    deviceId: string,
    parsed: PartyClientMessage,
  ): Promise<void> {
    const now = Date.now();
    const view = projectPartyView(stored.session, deviceId, now);

    if (parsed.type === 'stroke') {
      const strokes = [...stored.session.strokes, parsed.points];
      const session = { ...stored.session, strokes };
      await this.save({ ...stored, session });
      this.broadcastViews(stored.lobby, session);
      return;
    }

    if (parsed.type === 'clearCanvas') {
      const session = { ...stored.session, strokes: [] as Stroke[] };
      await this.save({ ...stored, session });
      this.broadcastViews(stored.lobby, session);
      return;
    }

    if (parsed.type === 'leave') {
      // Soft leave during play — keep seat in game
      try {
        ws.close(1000, 'left');
      } catch {
        /* ignore */
      }
      return;
    }

    const cmd = this.toEngineCommand(parsed, now, view);
    if (!cmd) {
      this.send(ws, {
        type: 'error',
        errorCode: 'BAD_REQUEST',
        errorMessage: 'Unknown or forbidden play message',
      });
      return;
    }

    const session = applyPartyCommand(stored.session, cmd);
    await this.save({ ...stored, session });
    this.broadcastViews(stored.lobby, session);
    if (this.needsTick(session)) {
      await this.ctx.storage.setAlarm(Date.now() + TICK_MS);
    } else {
      await this.ctx.storage.deleteAlarm();
    }
  }

  private toEngineCommand(
    parsed: PartyClientMessage,
    now: number,
    view: ReturnType<typeof projectPartyView>,
  ): Parameters<typeof applyPartyCommand>[1] | null {
    switch (parsed.type) {
      case 'ready':
        return view.canReady ? { type: 'ready', now } : null;
      case 'guessed':
        return view.canAct ? { type: 'guessed', now } : null;
      case 'skip':
        return view.canAct ? { type: 'skip', now } : null;
      case 'forbidden':
        return view.canAct ? { type: 'forbidden', now } : null;
      case 'continue':
        return view.canContinue ? { type: 'continue' } : null;
      case 'confirmReview':
        return view.canContinue ? { type: 'confirmReview' } : null;
      case 'nextWord':
        return view.youAreExplainer ? { type: 'nextWord' } : null;
      case 'reveal':
        return view.youAreExplainer ? { type: 'reveal', now } : null;
      case 'notGuessed':
        return view.canAct ? { type: 'notGuessed', now } : null;
      case 'personPart':
        return view.youAreExplainer
          ? { type: 'personPart', part: parsed.part, value: parsed.value, now }
          : null;
      case 'endGame':
        return { type: 'endGame' };
      default:
        return null;
    }
  }

  private needsTick(session: PartyGameSession): boolean {
    const p = session.game.phase;
    return (
      p === 'COUNTDOWN' ||
      p === 'TURN_ACTIVE' ||
      p === 'WORD_ACTIVE' ||
      p === 'WORD_HIDDEN' ||
      p === 'WORD_DONE'
    );
  }

  private async handleCreate(request: Request, code: string): Promise<Response> {
    const existing = await this.load();
    if (existing) {
      return this.reject(AppError.badRequest('Room code already in use'));
    }

    let body: { deviceId?: string; name?: string };
    try {
      body = (await request.json()) as { deviceId?: string; name?: string };
    } catch {
      return this.reject(AppError.badRequest('Invalid JSON'));
    }

    try {
      const lobby = createPartyLobby({
        code,
        deviceId: String(body.deviceId ?? ''),
        name: String(body.name ?? ''),
      });
      await this.save({ mode: 'lobby', lobby });
      return json({ ok: true, lobby: partySnapshot(lobby) });
    } catch (err) {
      if (err instanceof PartyLobbyError) {
        return this.reject(AppError.badRequest(err.code));
      }
      throw err;
    }
  }

  private async handleWs(request: Request, code: string): Promise<Response> {
    const url = new URL(request.url);
    const deviceId =
      request.headers.get(ELIAS_PARTY_DEVICE_HEADER) ??
      url.searchParams.get('deviceId');
    const name = url.searchParams.get('name') ?? '';
    if (!deviceId) {
      return this.reject(AppError.badRequest('Missing deviceId'));
    }

    let stored = await this.load();
    if (!stored) {
      return this.reject(AppError.notFound('Room not found'));
    }
    if (stored.lobby.code !== code) {
      return this.reject(AppError.badRequest('Code mismatch'));
    }

    if (stored.mode === 'lobby') {
      try {
        const lobby = joinPartyLobby(stored.lobby, {
          deviceId,
          name: name || 'Player',
        });
        stored = { mode: 'lobby', lobby };
        await this.save(stored);
      } catch (err) {
        if (err instanceof PartyLobbyError) {
          return this.reject(AppError.badRequest(err.code));
        }
        throw err;
      }
    } else if (!stored.session.game.players.some((p) => p.id === deviceId)) {
      // Late join mid-game not allowed
      return this.reject(AppError.forbidden('Game already started'));
    }

    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ code, deviceId } satisfies SocketAttachment);
    this.send(server, { type: 'hello', code, deviceId });

    if (stored.mode === 'lobby') {
      this.broadcastLobby(stored.lobby);
    } else {
      this.sendView(server, stored.lobby, stored.session, deviceId);
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  private async load(): Promise<Stored | null> {
    const raw = (await this.ctx.storage.get<Stored>(STORAGE_KEY)) ?? null;
    if (!raw) return null;
    // Migrate lobbies created before party options existed.
    const options = normalizePartyOptions(
      (raw.lobby as PartyLobby & { options?: PartyOptions }).options,
    );
    return {
      ...raw,
      lobby: { ...raw.lobby, options },
    };
  }

  private async save(stored: Stored): Promise<void> {
    await this.ctx.storage.put(STORAGE_KEY, stored);
  }

  private broadcastLobby(lobby: PartyLobby): void {
    this.broadcast({
      type: 'lobby',
      lobby: partySnapshot(lobby),
      canStart: canStartPartyLobby(lobby),
    });
  }

  private broadcastViews(lobby: PartyLobby, session: PartyGameSession): void {
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (!att?.deviceId) continue;
      this.sendView(ws, lobby, session, att.deviceId, now);
    }
  }

  private sendView(
    ws: WebSocket,
    lobby: PartyLobby,
    session: PartyGameSession,
    deviceId: string,
    now = Date.now(),
  ): void {
    this.send(ws, {
      type: 'view',
      view: projectPartyView(session, deviceId, now),
      hostDeviceId: lobby.hostDeviceId,
    });
  }

  private broadcast(msg: PartyServerMessage): void {
    for (const ws of this.ctx.getWebSockets()) {
      this.send(ws, msg);
    }
  }

  private send(ws: WebSocket, msg: PartyServerMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* socket gone */
    }
  }

  private reject(err: AppError): Response {
    const { status, body } = toErrorBody(err);
    return json(body, { status });
  }
}
