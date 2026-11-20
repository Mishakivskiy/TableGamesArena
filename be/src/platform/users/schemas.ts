import { z } from 'zod';
import { UuidSchema } from '../../shared/types/ids.js';

export const DisplayNameSchema = z.string().trim().min(1).max(32);

/** Fixed set of 6 profile “photos” (emoji). */
export const ProfileAvatarSchema = z.enum(['🎲', '🦊', '🐸', '🦉', '🐯', '🐉']);
export type ProfileAvatar = z.infer<typeof ProfileAvatarSchema>;

export const ProfileSchema = z.object({
  id: UuidSchema,
  displayName: DisplayNameSchema,
  avatarEmoji: ProfileAvatarSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const UpdateProfileInputSchema = z.object({
  displayName: DisplayNameSchema,
  avatarEmoji: ProfileAvatarSchema,
});
export type UpdateProfileInput = z.infer<typeof UpdateProfileInputSchema>;
