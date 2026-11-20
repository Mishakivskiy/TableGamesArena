export {
  DEFAULT_LOCALE,
  isLocale,
  LOCALE_COOKIE,
  LOCALE_LABELS,
  LOCALES,
  type Locale,
} from "./config";
export { LanguageSwitcher } from "./LanguageSwitcher";
export { LocaleProvider, useLocale, useT } from "./LocaleProvider";
export { cardName, cardText, createTranslator } from "./translate";
