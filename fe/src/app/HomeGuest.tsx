"use client";

import Link from "next/link";
import { BrandMark } from "@/shared/components/BrandMark";
import { useT } from "@/shared/i18n";

export function HomeGuest() {
  const t = useT();

  return (
    <section className="stack">
      <div className="row" style={{ alignItems: "center", gap: 14 }}>
        <BrandMark size={48} />
        <h1 style={{ margin: 0 }}>{t("home.title")}</h1>
      </div>
      <p className="muted">{t("home.subtitle")}</p>
      <div className="row">
        <Link href="/login" className="btn">
          {t("home.continueGoogle")}
        </Link>
        <Link href="/lobby" className="btn secondary">
          {t("home.goLobby")}
        </Link>
      </div>
      <div className="card stack" style={{ marginTop: 8 }}>
        <h2 className="card-title" style={{ marginBottom: 0 }}>
          {t("home.playElias")}
        </h2>
        <p className="muted" style={{ margin: 0 }}>
          {t("home.eliasHint")}
        </p>
        <Link href="/games/elias" className="btn">
          {t("home.playElias")}
        </Link>
      </div>
    </section>
  );
}
