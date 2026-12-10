import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Хто я?",
  description:
    "Вечірня гра на одному телефоні: телефон на лобі, команда пояснює, ти вгадуєш нахилом.",
  applicationName: "Хто я?",
  manifest: "/games/who-am-i/pwa/who-am-i.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Хто я?",
    statusBarStyle: "black-translucent",
  },
  // TODO: dedicated Who Am I icons; Elias art is a placeholder.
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
  themeColor: "#06030f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function WhoAmILayout({ children }: { children: ReactNode }) {
  return children;
}
