import Link from "next/link";
import { SignOutButton } from "@/platform/auth/SignOutButton";
import { isSupabaseConfigured } from "@/shared/api/config";
import { createSupabaseServerClient } from "@/shared/api/supabase-server";

export async function LobbyView() {
  if (!isSupabaseConfigured) {
    return (
      <section className="stack">
        <h1>Lobby</h1>
        <p className="error">
          Supabase env vars are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in the root .env.
        </p>
      </section>
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const name = (user?.user_metadata?.display_name as string | undefined) ?? user?.email;

  return (
    <section className="stack">
      <h1>Lobby</h1>
      {user ? (
        <>
          <p className="muted">
            Signed in as <strong>{name}</strong>
            {name !== user.email && ` (${user.email})`}
          </p>
          <p>Rooms coming next.</p>
          <div>
            <SignOutButton />
          </div>
        </>
      ) : (
        <>
          <p className="muted">You are not signed in.</p>
          <div>
            <Link href="/login" className="btn">
              Log in
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
