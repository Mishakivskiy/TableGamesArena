import type { Locale } from "../config";
import { en, type Messages } from "./en";
import { uk } from "./uk";

export const dictionaries: Record<Locale, Messages> = { en, uk };

export type { Messages };
export { en, uk };
