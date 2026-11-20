/** Header set by the Worker (never trusted from clients) naming the room a Durable Object serves. */
export const ROOM_ID_HEADER = 'x-room-id';

/** Authenticated player id set by the Worker after JWT verification (never trusted from clients). */
export const ROOM_PLAYER_ID_HEADER = 'x-player-id';

/** Sub-route action for non-WS DO fetches (init game, etc.). */
export const ROOM_ACTION_HEADER = 'x-room-action';

export type RoomWsOutbound =
  | { type: 'hello'; roomId: string }
  | { type: 'view'; view: unknown; events?: unknown[] }
  | { type: 'ack'; commandId: string; duplicate?: boolean }
  | {
      type: 'error';
      errorCode: string;
      errorMessage: string;
      commandId?: string;
      details?: unknown;
    };
