export const LOCALES = ["en", "uk"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "tga_locale";
export const LOCALE_STORAGE_KEY = "tga.locale";

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  uk: "Українська",
};

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "uk";
}
