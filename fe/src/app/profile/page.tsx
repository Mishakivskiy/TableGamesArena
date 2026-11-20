import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/shared/api/config";
import { createSupabaseServerClient } from "@/shared/api/supabase-server";
import { isProfileAvatar, type Profile } from "@/shared/types/profile";
import {
  ProfileConfiguredMissing,
  ProfileLoadError,
  ProfilePageBody,
} from "./ProfilePageClient";

export const metadata = { title: "Profile · Table Games Arena" };

export default async function ProfilePage() {
  if (!isSupabaseConfigured) {
    return <ProfileConfiguredMissing />;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_emoji, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !data) {
    return <ProfileLoadError />;
  }

  const profile: Profile = {
    id: data.id,
    display_name: data.display_name,
    avatar_emoji: isProfileAvatar(data.avatar_emoji) ? data.avatar_emoji : "🎲",
    created_at: data.created_at,
    updated_at: data.updated_at,
  };

  return <ProfilePageBody profile={profile} />;
}
