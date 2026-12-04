import { AugenkrebsMusic } from "@/components/augenkrebs-music";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { cookies } from "next/headers";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Organizer", template: "%s · Organizer" },
  description: "Digitaler Organizer für Termine, Aufgaben, Kontakte und Dokumente",
  appleWebApp: { capable: true, title: "Organizer", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1115" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html
      lang="de"
      className={`${inter.variable} h-full antialiased`}
      data-theme={theme === "system" ? undefined : theme}
    >
      <body className="min-h-full">
        {children}
        <ServiceWorkerRegister />
        <AugenkrebsMusic />
      </body>
    </html>
  );
}
