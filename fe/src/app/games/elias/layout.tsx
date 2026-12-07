import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Еліас — гра в слова",
  description:
    "Вечіркова командна гра в слова на одному телефоні: пояснюй слова, табу, малювання, відомі люди та англійська.",
  applicationName: "Еліас",
  manifest: "/games/elias/pwa/elias.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Еліас",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/games/elias/pwa/favicon.ico", sizes: "16x16 32x32 48x48" },
      {
        url: "/games/elias/pwa/favicon-32.png",
        sizes: "32x32",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "/games/elias/pwa/apple-touch-icon-180.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#F26037",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function EliasLayout({ children }: { children: ReactNode }) {
  return children;
}
