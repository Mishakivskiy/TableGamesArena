import { CommandEnvelopeSchema } from '../../game-runtime/contracts/envelope.js';

/** Result of handling one inbound WebSocket frame. Always JSON-serialisable. */
export type RoomReply =
  | { ok: true; type: 'ack'; commandId: string; echo: unknown }
  | { ok: false; type: 'error'; errorCode: 'INVALID_JSON' | 'INVALID_ENVELOPE'; errorMessage: string; details?: unknown };

/**
 * Stub: parse + validate a command envelope and ack it.
 * No lifecycle, authz, or plugin dispatch yet (see docs/architecture/game-runtime.md §5).
 */
export function handleRoomMessage(raw: string | ArrayBuffer): RoomReply {
  const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, type: 'error', errorCode: 'INVALID_JSON', errorMessage: 'Message is not valid JSON' };
  }

  const parsed = CommandEnvelopeSchema.safeParse(data);
  if (!parsed.success) {
    return {
      ok: false,
      type: 'error',
      errorCode: 'INVALID_ENVELOPE',
      errorMessage: 'Message is not a valid command envelope',
      details: parsed.error.flatten(),
    };
  }
  return { ok: true, type: 'ack', commandId: parsed.data.commandId, echo: parsed.data };
}
