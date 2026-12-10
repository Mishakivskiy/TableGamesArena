"use client";

import { useT } from "@/shared/i18n";

type ModeSelectProps = {
  onOnePhone: () => void;
  onMultiPhone: () => void;
  onBack: () => void;
};

/** Elias: one shared phone vs many phones (voice = table / Discord). */
export function ModeSelect({
  onOnePhone,
  onMultiPhone,
  onBack,
}: ModeSelectProps) {
  const t = useT();

  return (
    <section className="elias-lobby">
      <button
        type="button"
        className="btn secondary elias-back-menu"
        onClick={onBack}
      >
        {t("elias.lobby.backToMenu")}
      </button>

      <div className="elias-panel stack">
        <h1>{t("elias.mode.title")}</h1>
        <p className="muted">{t("elias.mode.subtitle")}</p>

        <nav className="arena-game-list" aria-label={t("elias.mode.title")}>
          <button
            type="button"
            className="arena-game-option is-live"
            onClick={onOnePhone}
          >
            <span className="arena-game-option-title">
              {t("elias.mode.onePhoneTitle")}
            </span>
            <span className="arena-game-option-hint muted">
              {t("elias.mode.onePhoneHint")}
            </span>
          </button>

          <button
            type="button"
            className="arena-game-option is-live"
            onClick={onMultiPhone}
          >
            <span className="arena-game-option-title">
              {t("elias.mode.multiPhoneTitle")}
            </span>
            <span className="arena-game-option-hint muted">
              {t("elias.mode.multiPhoneHint")}
            </span>
          </button>
        </nav>
      </div>
    </section>
  );
}
