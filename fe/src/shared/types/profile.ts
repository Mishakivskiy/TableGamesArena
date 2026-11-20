export const PROFILE_AVATARS = ["🎲", "🦊", "🐸", "🦉", "🐯", "🐉"] as const;

export type ProfileAvatar = (typeof PROFILE_AVATARS)[number];

export function isProfileAvatar(value: string): value is ProfileAvatar {
  return (PROFILE_AVATARS as readonly string[]).includes(value);
}

export type Profile = {
  id: string;
  display_name: string;
  avatar_emoji: ProfileAvatar;
  created_at: string;
  updated_at: string;
};
