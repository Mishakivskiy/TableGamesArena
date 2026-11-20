import { DurableObject } from 'cloudflare:workers';
import { CommandEnvelopeSchema } from '../../game-runtime/contracts/envelope.js';
import { createSeededRandom } from '../../games/tiny-towns/engine/random.js';
import { tinyTownsPlugin } from '../../games/tiny-towns/engine/plugin.js';
import type { TinyTownsState } from '../../games/tiny-towns/engine/state.js';
import { TinyTownsCommandSchema } from '../../games/tiny-towns/schemas/commands.js';
import {
  TinyTownsOptionsSchema,
  type TinyTownsOptions,
} from '../../games/tiny-towns/schemas/options.js';
import {
  ROOM_ACTION_HEADER,
  ROOM_ID_HEADER,
  ROOM_PLAYER_ID_HEADER,
  type RoomWsOutbound,
} from '../../realtime/websocket/protocol.js';
import { AppError, toErrorBody } from '../../shared/errors/index.js';
import type { Env } from './env.js';
import { json } from './http.js';
import {
  appendTransition,
  rememberCommandId,
  wasCommandApplied,
  type StoredSession,
} from './room-session.js';

interface SocketAttachment {
  roomId: string;
  playerId: string;
}

const STORAGE_KEY = 'session';

/**
 * One instance per room. Holds Tiny Towns authoritative state, serves WS clients,
 * and accepts POST init from the Worker.
 */
export class RoomDurableObject extends DurableObject<Env> {
  override async fetch(request: Request): Promise<Response> {
    const roomId = request.headers.get(ROOM_ID_HEADER);
    if (!roomId) {
      return this.reject(AppError.badRequest('Missing room id'));
    }

    const action = request.headers.get(ROOM_ACTION_HEADER);
    if (request.method === 'POST' && action === 'init') {
      return this.handleInit(request, roomId);
    }
    if (request.method === 'GET' && action === 'status') {
      const session = await this.loadSession();
      return json({
        ok: true,
        ready: Boolean(session),
        phase: session?.state.phase ?? null,
        round: session?.state.round ?? null,
      });
    }

    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      return this.reject(AppError.upgradeRequired('Expected WebSocket upgrade'));
    }

    const playerId =
      request.headers.get(ROOM_PLAYER_ID_HEADER) ??
      new URL(request.url).searchParams.get('playerId');
    if (!playerId) {
      return this.reject(AppError.badRequest('Missing authenticated player id'));
    }

    const session = await this.loadSession();
    if (!session) {
      return this.reject(AppError.badRequest('Game not initialized'));
    }
    if (!session.state.players.some((p) => p.id === playerId)) {
      return this.reject(AppError.forbidden('Player not in this game'));
    }

    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ roomId, playerId } satisfies SocketAttachment);
    this.send(server, { type: 'hello', roomId });
    this.send(server, {
      type: 'view',
      view: tinyTownsPlugin.projectView(session.state, playerId),
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(
    ws: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment?.playerId) {
      this.send(ws, {
        type: 'error',
        errorCode: 'NO_ATTACHMENT',
        errorMessage: 'Socket is not bound to a player',
      });
      return;
    }

    const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      this.send(ws, {
        type: 'error',
        errorCode: 'INVALID_JSON',
        errorMessage: 'Message is not valid JSON',
      });
      return;
    }

    const envelope = CommandEnvelopeSchema.safeParse(data);
    if (!envelope.success) {
      this.send(ws, {
        type: 'error',
        errorCode: 'INVALID_ENVELOPE',
        errorMessage: 'Message is not a valid command envelope',
        details: envelope.error.flatten(),
      });
      return;
    }

    if (envelope.data.playerId !== attachment.playerId) {
      this.send(ws, {
        type: 'error',
        errorCode: 'PLAYER_MISMATCH',
        errorMessage: 'playerId does not match socket',
        commandId: envelope.data.commandId,
      });
      return;
    }

    const session = await this.loadSession();
    if (!session) {
      this.send(ws, {
        type: 'error',
        errorCode: 'NOT_READY',
        errorMessage: 'Game not initialized',
        commandId: envelope.data.commandId,
      });
      return;
    }

    const cmdParsed = TinyTownsCommandSchema.safeParse({
      type: envelope.data.type,
      payload: envelope.data.payload,
    });
    if (!cmdParsed.success) {
      this.send(ws, {
        type: 'error',
        errorCode: 'INVALID_COMMAND',
        errorMessage: 'Invalid Tiny Towns command payload',
        commandId: envelope.data.commandId,
        details: cmdParsed.error.flatten(),
      });
      return;
    }

    const commandId = envelope.data.commandId;

    // Idempotency: duplicate commandId → same ack, no second apply.
    if (wasCommandApplied(session.appliedCommandIds, commandId)) {
      this.send(ws, { type: 'ack', commandId, duplicate: true });
      this.send(ws, {
        type: 'view',
        view: tinyTownsPlugin.projectView(session.state, attachment.playerId),
      });
      return;
    }

    const meta = {
      playerId: attachment.playerId,
      at: Date.now(),
      commandId,
    };
    const check = tinyTownsPlugin.validate(session.state, cmdParsed.data, meta);
    if (!check.ok) {
      this.send(ws, {
        type: 'error',
        errorCode: check.code,
        errorMessage: check.message,
        commandId,
      });
      return;
    }

    const prevPhase = session.state.phase;
    const prevRound = session.state.round;
    const result = tinyTownsPlugin.apply(session.state, cmdParsed.data, meta);
    this.assertPhaseBarrier(result.state);

    let transitionLog = appendTransition(session.transitionLog, {
      at: meta.at,
      round: result.state.round,
      phase: result.state.phase,
      playerId: attachment.playerId,
      commandType: cmdParsed.data.type,
      commandId,
      note:
        result.state.phase !== prevPhase || result.state.round !== prevRound
          ? `${prevPhase}@${prevRound}→${result.state.phase}@${result.state.round}`
          : undefined,
    });

    await this.saveSession({
      state: result.state,
      appliedCommandIds: rememberCommandId(session.appliedCommandIds, commandId),
      transitionLog,
    });

    this.send(ws, { type: 'ack', commandId });
    this.broadcastViews(result.state, result.events);
  }

  override webSocketClose(
    ws: WebSocket,
    code: number,
    _reason: string,
    _wasClean: boolean,
  ): void {
    try {
      ws.close(code, 'Durable Object is closing WebSocket');
    } catch {
      // already closed
    }
  }

  private async handleInit(request: Request, roomId: string): Promise<Response> {
    const existing = await this.loadSession();
    if (existing) {
      return json({
        ok: true,
        alreadyStarted: true,
        phase: existing.state.phase,
        round: existing.state.round,
      });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return this.reject(AppError.badRequest('Invalid JSON body'));
    }

    const parsed = InitBodySchema(body);
    if (!parsed.ok) {
      return this.reject(AppError.badRequest(parsed.message));
    }

    const options: TinyTownsOptions = TinyTownsOptionsSchema.parse({
      ...parsed.data.options,
      seed: parsed.data.seed,
      mode: parsed.data.options.mode ?? 'STANDARD',
    });

    const state = tinyTownsPlugin.setup({
      roomId,
      players: parsed.data.players,
      options,
      random: createSeededRandom(parsed.data.seed),
    });

    await this.saveSession({
      state,
      appliedCommandIds: [],
      transitionLog: [
        {
          at: Date.now(),
          round: state.round,
          phase: state.phase,
          playerId: 'system',
          commandType: 'init',
          commandId: 'init',
        },
      ],
    });
    return json({
      ok: true,
      alreadyStarted: false,
      phase: state.phase,
      round: state.round,
      activeCards: state.activeCards,
    });
  }

  /**
   * Audit lockstep: if every required player is ready for the current barrier
   * phase, the plugin should already have advanced. Log when that invariant fails.
   */
  private assertPhaseBarrier(state: TinyTownsState): void {
    const barrier = tinyTownsPlugin.phaseBarrier?.(state);
    if (!barrier || state.phase !== barrier.phase) return;

    const requiredIds =
      barrier.required === 'ALL_ACTIVE'
        ? state.players.filter((p) => !p.completed).map((p) => p.id)
        : barrier.required;
    if (requiredIds.length === 0) return;

    const allReady = requiredIds.every((id) =>
      barrier.readyPredicate(state, id),
    );
    if (allReady) {
      console.error(
        `[phaseBarrier] all ready but still in ${barrier.phase} round=${state.round}`,
        { requiredIds },
      );
    }
  }

  private broadcastViews(state: TinyTownsState, events: unknown[]): void {
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = ws.deserializeAttachment() as SocketAttachment | null;
      if (!attachment?.playerId) continue;
      this.send(ws, {
        type: 'view',
        view: tinyTownsPlugin.projectView(state, attachment.playerId),
        events,
      });
    }
  }

  private send(ws: WebSocket, msg: RoomWsOutbound): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // socket gone
    }
  }

  private async loadSession(): Promise<StoredSession | null> {
    return (await this.ctx.storage.get<StoredSession>(STORAGE_KEY)) ?? null;
  }

  private async saveSession(session: StoredSession): Promise<void> {
    await this.ctx.storage.put(STORAGE_KEY, session);
  }

  private reject(err: AppError): Response {
    const { status, body } = toErrorBody(err);
    return json(body, { status });
  }
}

function InitBodySchema(body: unknown):
  | {
      ok: true;
      data: {
        seed: string;
        players: { id: string; seat: number }[];
        options: Partial<TinyTownsOptions>;
      };
    }
  | { ok: false; message: string } {
  if (!body || typeof body !== 'object') return { ok: false, message: 'Body required' };
  const b = body as Record<string, unknown>;
  if (typeof b.seed !== 'string' || !b.seed) {
    return { ok: false, message: 'seed required' };
  }
  if (!Array.isArray(b.players) || b.players.length < 1) {
    return { ok: false, message: 'players required' };
  }
  const players: { id: string; seat: number }[] = [];
  for (const p of b.players) {
    if (!p || typeof p !== 'object') return { ok: false, message: 'bad player' };
    const row = p as Record<string, unknown>;
    if (typeof row.id !== 'string' || typeof row.seat !== 'number') {
      return { ok: false, message: 'player needs id and seat' };
    }
    players.push({ id: row.id, seat: row.seat });
  }
  const options =
    b.options && typeof b.options === 'object'
      ? (b.options as Partial<TinyTownsOptions>)
      : {};
  return { ok: true, data: { seed: b.seed, players, options } };
}
