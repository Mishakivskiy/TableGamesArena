"use client";

import { useT } from "@/shared/i18n";

export function LobbyMissingConfig() {
  const t = useT();
  return <p className="error">{t("lobby.supabaseMissing")}</p>;
}
