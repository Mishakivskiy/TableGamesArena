"use client";

import Link from "next/link";
import { BrandMark } from "@/shared/components/BrandMark";
import { LanguageSwitcher, useT } from "@/shared/i18n";

/** Thin web landing — the real game picker lives in the Elias PWA route. */
export function HomeGuest() {
  const t = useT();

  return (
    <section className="arena-home">
      <div className="arena-home-top">
        <LanguageSwitcher />
      </div>

      <header className="arena-home-brand">
        <BrandMark size={44} />
        <h1>{t("brand")}</h1>
        <p className="muted">{t("home.subtitle")}</p>
      </header>

      <div className="arena-game-list">
        <Link href="/games/elias" className="arena-game-option is-live">
          <span className="arena-game-option-title">{t("home.chooseGame")}</span>
          <span className="arena-game-option-hint muted">
            {t("home.eliasHint")}
          </span>
        </Link>
      </div>
    </section>
  );
}
