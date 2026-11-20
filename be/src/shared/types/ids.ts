import { z } from 'zod';

export const UuidSchema = z.string().uuid();
export type Uuid = z.infer<typeof UuidSchema>;

export const GameIdSchema = z.enum(['tiny-towns']);
export type GameId = z.infer<typeof GameIdSchema>;
