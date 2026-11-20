"use client";

import Link from "next/link";
import { ProfileForm } from "@/platform/profile/ProfileForm";
import { useT } from "@/shared/i18n";
import type { Profile } from "@/shared/types/profile";

export function ProfileConfiguredMissing() {
  const t = useT();
  return <p className="error">{t("profile.supabaseMissing")}</p>;
}

export function ProfileLoadError() {
  const t = useT();
  return (
    <section className="stack">
      <h1>{t("profile.title")}</h1>
      <p className="error">{t("profile.loadFailed")}</p>
      <Link href="/lobby" className="btn secondary">
        {t("profile.backLobby")}
      </Link>
    </section>
  );
}

export function ProfilePageBody({ profile }: { profile: Profile }) {
  const t = useT();
  return (
    <section className="stack">
      <ProfileForm profile={profile} />
      <Link href="/lobby" className="btn secondary">
        {t("profile.backLobby")}
      </Link>
    </section>
  );
}
