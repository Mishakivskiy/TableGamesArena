import { redirect } from "next/navigation";
import { RoomLobby } from "@/platform/rooms/RoomLobby";
import type { RoomPlayerView, RoomRow } from "@/platform/rooms/types";
import { isSupabaseConfigured } from "@/shared/api/config";
import { createSupabaseServerClient } from "@/shared/api/supabase-server";
import { isProfileAvatar } from "@/shared/types/profile";
import {
  RoomNotFound,
  RoomNotMember,
  RoomSupabaseMissing,
} from "./RoomGate";

type RoomPageProps = {
  params: Promise<{ roomId: string }>;
};

export default async function RoomPage({ params }: RoomPageProps) {
  const { roomId } = await params;

  if (!isSupabaseConfigured) {
    return <RoomSupabaseMissing />;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: room, error: roomError } = await supabase
    .from("rooms")
    .select("*")
    .eq("id", roomId)
    .maybeSingle();

  if (roomError || !room) {
    return <RoomNotFound />;
  }

  const { data: membership } = await supabase
    .from("room_players")
    .select("id")
    .eq("room_id", roomId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership && room.host_id !== user.id) {
    return <RoomNotMember />;
  }

  const { data: rows } = await supabase
    .from("room_players")
    .select("id, room_id, user_id, seat, is_ready, joined_at")
    .eq("room_id", roomId)
    .order("seat");

  const ids = (rows ?? []).map((r) => r.user_id);
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_emoji")
    .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);

  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
  const players: RoomPlayerView[] = (rows ?? []).map((row) => {
    const profile = byId.get(row.user_id);
    return {
      ...row,
      display_name: profile?.display_name ?? "Player",
      avatar_emoji: isProfileAvatar(profile?.avatar_emoji ?? "")
        ? profile!.avatar_emoji
        : "🎲",
    };
  });

  return (
    <RoomLobby
      roomId={roomId}
      userId={user.id}
      initialRoom={room as RoomRow}
      initialPlayers={players}
    />
  );
}
