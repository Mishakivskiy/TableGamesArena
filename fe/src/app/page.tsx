import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/shared/api/config";
import { createSupabaseServerClient } from "@/shared/api/supabase-server";
import { HomeGuest } from "./HomeGuest";

export default async function HomePage() {
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect("/lobby");
  }

  return <HomeGuest />;
}
