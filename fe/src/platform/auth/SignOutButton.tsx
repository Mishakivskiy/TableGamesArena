"use client";

import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/shared/api/supabase";
import { useT } from "@/shared/i18n";

export function SignOutButton() {
  const router = useRouter();
  const t = useT();

  async function signOut() {
    await getSupabaseBrowserClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <button type="button" className="btn secondary" onClick={signOut}>
      {t("nav.signOut")}
    </button>
  );
}

/** Compact variant for the site header. */
export function SignOutLink() {
  const router = useRouter();
  const t = useT();

  async function signOut() {
    await getSupabaseBrowserClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <button type="button" className="linkish" onClick={signOut}>
      {t("nav.signOut")}
    </button>
  );
}
