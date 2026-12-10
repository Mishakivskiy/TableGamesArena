import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { Manrope, Syne } from "next/font/google";
import { NeonDecor } from "@/shared/components/NeonDecor";
import { ShellMode } from "@/shared/components/ShellMode";
import { SiteHeader } from "@/shared/components/SiteHeader";
import {
  DEFAULT_LOCALE,
  isLocale,
  LOCALE_COOKIE,
  LocaleProvider,
  type Locale,
} from "@/shared/i18n";
import "./globals.css";

const display = Syne({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["600", "700", "800"],
});

const body = Manrope({
  subsets: ["latin", "cyrillic"],
  variable: "--font-body",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Table Games Arena",
  description: "Play table games online with friends.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const raw = cookieStore.get(LOCALE_COOKIE)?.value;
  const initialLocale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;

  return (
    <html
      lang={initialLocale === "uk" ? "uk" : "en"}
      className={`${display.variable} ${body.variable}`}
    >
      <body>
        <LocaleProvider initialLocale={initialLocale}>
          <ShellMode />
          <div className="app-bg" aria-hidden />
          <NeonDecor />
          <SiteHeader />
          <main className="container">{children}</main>
        </LocaleProvider>
      </body>
    </html>
  );
}
