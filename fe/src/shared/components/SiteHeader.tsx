import { isSupabaseConfigured } from "@/shared/api/config";
import { createSupabaseServerClient } from "@/shared/api/supabase-server";
import { isProfileAvatar } from "@/shared/types/profile";
import { SiteHeaderClient } from "./SiteHeaderClient";

export async function SiteHeader() {
  let signedIn = false;
  let avatar = "🎲";
  let name = "";

  if (isSupabaseConfigured) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        signedIn = true;
        const { data: profile } = await supabase
          .from("profiles")
          .select("display_name, avatar_emoji")
          .eq("id", user.id)
          .maybeSingle();
        name = profile?.display_name ?? "Player";
        avatar = isProfileAvatar(profile?.avatar_emoji ?? "")
          ? profile!.avatar_emoji
          : "🎲";
      }
    } catch {
      // Header stays public if session read fails.
    }
  }

  return (
    <SiteHeaderClient signedIn={signedIn} avatar={avatar} name={name} />
  );
}
