import { AugenkrebsMusic } from "@/components/augenkrebs-music";
import type { Metadata, Viewport } from "next";
import { Inter, Saira_Semi_Condensed } from "next/font/google";
import "./globals.css";
import { cookies } from "next/headers";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { I18nProvider } from "@/components/i18n-provider";
import { getLocale, getT } from "@/server/i18n";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
// Überschriften im Theme „Cockpit“ (technische, schmale Schrift wie auf der Visitenkarte)
const saira = Saira_Semi_Condensed({
  variable: "--font-saira",
  subsets: ["latin"],
  weight: ["600", "700"],
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getT();
  return {
    title: { default: "Organizer", template: "%s · Organizer" },
    description: tr("Digitaler Organizer für Termine, Aufgaben, Kontakte und Dokumente"),
    appleWebApp: { capable: true, title: "Organizer", statusBarStyle: "default" },
    icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const fixed = { hell: "#f6f7f9", dunkel: "#0f1115", cockpit: "#05081a", augenkrebs: "#ff00e6" } as const;
  return {
    themeColor:
      theme === "system"
        ? [
            { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
            { media: "(prefers-color-scheme: dark)", color: "#0f1115" },
          ]
        : fixed[theme],
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${inter.variable} ${saira.variable} h-full antialiased`}
      data-theme={theme === "system" ? undefined : theme}
    >
      <body className="min-h-full">
        <I18nProvider locale={locale}>
          {children}
          <AugenkrebsMusic />
        </I18nProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
