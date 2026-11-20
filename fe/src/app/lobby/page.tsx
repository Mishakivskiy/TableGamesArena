import { redirect } from "next/navigation";
import { LobbyHome } from "@/platform/rooms/LobbyHome";
import { isSupabaseConfigured } from "@/shared/api/config";
import { createSupabaseServerClient } from "@/shared/api/supabase-server";
import { isProfileAvatar } from "@/shared/types/profile";
import { LobbyMissingConfig } from "./LobbyMissingConfig";

export const metadata = { title: "Lobby · Table Games Arena" };

export default async function LobbyPage() {
  if (!isSupabaseConfigured) {
    return <LobbyMissingConfig />;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, avatar_emoji")
    .eq("id", user.id)
    .maybeSingle();

  const displayName =
    profile?.display_name ??
    (user.user_metadata?.full_name as string | undefined) ??
    user.email ??
    "Player";
  const avatarEmoji = isProfileAvatar(profile?.avatar_emoji ?? "")
    ? profile!.avatar_emoji
    : "🎲";

  return (
    <LobbyHome displayName={displayName} avatarEmoji={avatarEmoji} />
  );
}
