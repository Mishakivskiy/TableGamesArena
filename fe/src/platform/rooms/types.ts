import type { ProfileAvatar } from "@/shared/types/profile";

export type RoomRow = {
  id: string;
  join_code: string;
  host_id: string;
  status: "lobby" | "starting" | "in_game" | "finished";
  game_id: string | null;
  game_options: Record<string, unknown>;
  max_players: number;
  created_at: string;
  updated_at: string;
};

export type RoomPlayerRow = {
  id: string;
  room_id: string;
  user_id: string;
  seat: number;
  is_ready: boolean;
  joined_at: string;
};

export type RoomPlayerView = RoomPlayerRow & {
  display_name: string;
  avatar_emoji: ProfileAvatar;
};
