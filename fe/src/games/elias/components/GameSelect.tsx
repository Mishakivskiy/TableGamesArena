"use client";

import { BrandMark } from "@/shared/components/BrandMark";
import { LanguageSwitcher, useT } from "@/shared/i18n";

type GameSelectProps = {
  onPlayElias: () => void;
  onPlayWhoAmI: () => void;
};

/**
 * Arena hub inside the Elias PWA route — stay on /games/elias so iOS
 * standalone does not open Safari when picking another game.
 */
export function GameSelect({ onPlayElias, onPlayWhoAmI }: GameSelectProps) {
  const t = useT();

  return (
    <section className="arena-home">
      <div className="arena-home-top">
        <LanguageSwitcher />
      </div>

      <header className="arena-home-brand">
        <BrandMark size={44} />
        <h1>{t("brand")}</h1>
        <p className="muted">{t("home.chooseGame")}</p>
      </header>

      <nav className="arena-game-list" aria-label={t("home.chooseGame")}>
        <button
          type="button"
          className="arena-game-option is-live"
          onClick={onPlayElias}
        >
          <span className="arena-game-option-title">{t("home.eliasTitle")}</span>
          <span className="arena-game-option-hint muted">
            {t("home.eliasHint")}
          </span>
        </button>

        <button
          type="button"
          className="arena-game-option is-live"
          onClick={onPlayWhoAmI}
        >
          <span className="arena-game-option-title">{t("home.whoAmITitle")}</span>
          <span className="arena-game-option-hint muted">
            {t("home.whoAmIHint")}
          </span>
        </button>
      </nav>
    </section>
  );
}
