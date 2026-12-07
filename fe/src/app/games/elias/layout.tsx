import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Еліас 2.0",
  description:
    "Вечіркова командна гра в слова на одному телефоні: пояснюй слова, табу, малювання, відомі люди та англійська.",
  applicationName: "Еліас 2.0",
  manifest: "/games/elias/pwa/elias.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Еліас 2.0",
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
      {
        url: "/games/elias/pwa/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
    ],
    // iOS often prefers apple-touch-icon without a sizes attribute as well.
    apple: [
      { url: "/games/elias/pwa/apple-touch-icon-180.png" },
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
