import type { Locale } from "./config";
import { dictionaries, type Messages } from "./messages";

type NestedValue = string | { [key: string]: NestedValue };

function lookup(obj: NestedValue, path: string): string | undefined {
  const parts = path.split(".");
  let cur: NestedValue | undefined = obj;
  for (const part of parts) {
    if (cur == null || typeof cur === "string") return undefined;
    cur = cur[part];
  }
  return typeof cur === "string" ? cur : undefined;
}

export function interpolate(
  template: string,
  params?: Record<string, string | number>,
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    params[key] !== undefined ? String(params[key]) : `{${key}}`,
  );
}

export type TranslateFn = (
  key: string,
  params?: Record<string, string | number>,
) => string;

export function createTranslator(locale: Locale): TranslateFn {
  const dict = dictionaries[locale] as unknown as NestedValue;
  const fallback = dictionaries.en as unknown as NestedValue;

  return (key, params) => {
    const raw = lookup(dict, key) ?? lookup(fallback, key) ?? key;
    return interpolate(raw, params);
  };
}

export function cardName(
  locale: Locale,
  cardId: string,
  fallback: string,
): string {
  const entry = dictionaries[locale].cards[cardId];
  return entry?.name ?? fallback;
}

export function cardText(
  locale: Locale,
  cardId: string,
  fallback: string,
): string {
  const entry = dictionaries[locale].cards[cardId];
  return entry?.text ?? fallback;
}

export type { Messages };
