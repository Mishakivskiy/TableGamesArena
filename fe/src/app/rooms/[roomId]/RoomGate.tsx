"use client";

import Link from "next/link";
import { useT } from "@/shared/i18n";

export function RoomSupabaseMissing() {
  const t = useT();
  return <p className="error">{t("room.supabaseMissing")}</p>;
}

export function RoomNotFound() {
  const t = useT();
  return (
    <section className="stack">
      <h1>{t("room.notFound")}</h1>
      <p className="muted">{t("room.notFoundHint")}</p>
      <Link href="/lobby" className="btn">
        {t("room.backLobby")}
      </Link>
    </section>
  );
}

export function RoomNotMember() {
  const t = useT();
  return (
    <section className="stack">
      <h1>{t("room.notMember")}</h1>
      <p className="muted">{t("room.notMemberHint")}</p>
      <Link href="/lobby" className="btn">
        {t("room.backLobby")}
      </Link>
    </section>
  );
}
