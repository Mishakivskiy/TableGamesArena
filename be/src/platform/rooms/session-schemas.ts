import { z } from 'zod';
import { GameIdSchema, UuidSchema } from '../../shared/types/ids.js';

export const GameSessionStatusSchema = z.enum(['in_game', 'finished']);
export type GameSessionStatus = z.infer<typeof GameSessionStatusSchema>;

/** Row shape for public.game_sessions — opaque plugin state in `state`. */
export const GameSessionSchema = z.object({
  id: UuidSchema,
  roomId: UuidSchema,
  gameId: GameIdSchema,
  status: GameSessionStatusSchema,
  seed: z.string().min(1),
  state: z.record(z.unknown()),
  version: z.number().int().nonnegative(),
  startedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type GameSession = z.infer<typeof GameSessionSchema>;

export const CleanupRoomInputSchema = z.object({
  roomId: UuidSchema,
});
export type CleanupRoomInput = z.infer<typeof CleanupRoomInputSchema>;
