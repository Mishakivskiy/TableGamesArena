import { z } from 'zod';
import { GameIdSchema, UuidSchema } from '../../shared/types/ids.js';

/** Wire envelope for every in-game command over the Durable Object WebSocket. */
export const CommandEnvelopeSchema = z.object({
  roomId: UuidSchema,
  gameId: GameIdSchema,
  playerId: UuidSchema,
  commandId: UuidSchema,
  type: z.string().min(1),
  payload: z.unknown(),
});
export type CommandEnvelope = z.infer<typeof CommandEnvelopeSchema>;

export const CommandAckSchema = z.object({
  commandId: UuidSchema,
  ok: z.boolean(),
  errorCode: z.string().optional(),
  errorMessage: z.string().optional(),
  version: z.number().int().nonnegative().optional(),
});
export type CommandAck = z.infer<typeof CommandAckSchema>;
