"use client";

import { LOCALES, LOCALE_LABELS } from "./config";
import { useLocale } from "./LocaleProvider";

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useLocale();

  return (
    <label className="lang-switcher">
      <span className="sr-only">{t("nav.language")}</span>
      <select
        value={locale}
        aria-label={t("nav.language")}
        onChange={(e) => setLocale(e.target.value as typeof locale)}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code}>
            {LOCALE_LABELS[code]}
          </option>
        ))}
      </select>
    </label>
  );
}
