"use client";

import { useState } from "react";
import { getSupabaseBrowserClient } from "@/shared/api/supabase";
import { isSupabaseConfigured } from "@/shared/api/config";
import { useT } from "@/shared/i18n";

export function AuthForm() {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function signInWithGoogle() {
    setPending(true);
    setError(null);

    try {
      if (!isSupabaseConfigured) {
        throw new Error(t("auth.supabaseMissing"));
      }

      const supabase = getSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });
      if (error) throw error;
    } catch (err) {
      setError(err instanceof Error ? err.message : t("auth.somethingWrong"));
      setPending(false);
    }
  }

  return (
    <div className="card">
      <h1>{t("auth.title")}</h1>
      <p className="muted">{t("auth.subtitle")}</p>
      <div className="stack" style={{ marginTop: 16 }}>
        {error && <p className="error">{error}</p>}
        <button
          type="button"
          className="btn"
          onClick={signInWithGoogle}
          disabled={pending}
        >
          {pending ? t("auth.redirecting") : t("auth.continueGoogle")}
        </button>
      </div>
    </div>
  );
}
