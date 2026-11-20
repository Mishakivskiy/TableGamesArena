import { z } from 'zod';
import { GameIdSchema, UuidSchema } from '../../shared/types/ids.js';

export const RoomStatusSchema = z.enum([
  'lobby',
  'starting',
  'in_game',
  'finished',
]);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

export const JoinCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/, 'Join code must be 6 alphanumeric characters');

export const CreateRoomInputSchema = z.object({
  displayName: z.string().trim().min(1).max(32).optional(),
  maxPlayers: z.number().int().min(1).max(6).default(6),
  gameId: GameIdSchema.default('tiny-towns'),
});
export type CreateRoomInput = z.infer<typeof CreateRoomInputSchema>;

export const JoinRoomInputSchema = z.object({
  joinCode: JoinCodeSchema,
});
export type JoinRoomInput = z.infer<typeof JoinRoomInputSchema>;

export const SelectGameInputSchema = z.object({
  roomId: UuidSchema,
  gameId: GameIdSchema,
});
export type SelectGameInput = z.infer<typeof SelectGameInputSchema>;

export const SetReadyInputSchema = z.object({
  roomId: UuidSchema,
  isReady: z.boolean(),
});
export type SetReadyInput = z.infer<typeof SetReadyInputSchema>;

export const StartGameInputSchema = z.object({
  roomId: UuidSchema,
  /** Game-specific options; validated by the plugin after envelope parse. */
  gameOptions: z.record(z.unknown()).default({}),
});
export type StartGameInput = z.infer<typeof StartGameInputSchema>;

export const RoomPlayerSchema = z.object({
  id: UuidSchema,
  roomId: UuidSchema,
  userId: UuidSchema,
  seat: z.number().int().min(0).max(5),
  isReady: z.boolean(),
  displayName: z.string().min(1).max(32),
  avatarEmoji: z.enum(['🎲', '🦊', '🐸', '🦉', '🐯', '🐉']),
  joinedAt: z.string().datetime(),
});
export type RoomPlayer = z.infer<typeof RoomPlayerSchema>;

export const RoomSchema = z.object({
  id: UuidSchema,
  joinCode: JoinCodeSchema,
  hostId: UuidSchema,
  status: RoomStatusSchema,
  gameId: GameIdSchema.nullable(),
  gameOptions: z.record(z.unknown()),
  maxPlayers: z.number().int().min(1).max(6),
  players: z.array(RoomPlayerSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Room = z.infer<typeof RoomSchema>;
