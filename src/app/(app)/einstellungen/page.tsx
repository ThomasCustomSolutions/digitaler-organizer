import { getT } from "@/server/i18n";
import { cookies, headers } from "next/headers";
import { requireUser } from "@/lib/session";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { PasswordForm, ProfileForm } from "./forms";
import { PushSettings } from "./push-settings";
import { NewsForm } from "./news-form";
import { WeatherForm } from "./weather-form";
import { CalendarFeed } from "./calendar-feed";
import { ApiKeys } from "./api-keys";
import { DataExchange, type ExchangeArea } from "./data-exchange";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { API_AREAS, type Perm } from "@/lib/permissions";
import { RESOURCES } from "@/server/api/resources";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Einstellungen") };
}

export default async function SettingsPage() {
  const tr = await getT();
  const user = await requireUser();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const profile = await db.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { position: true, phone: true, mobile: true, newsTopics: true, weatherCity: true, calendarToken: true },
  });
  // API: nur sichtbar mit mindestens einem API-Recht (Standard: nur Admins)
  const apiPerm = (area: string, level: "lesen" | "schreiben") =>
    level === "schreiben" && !API_AREAS.find((a) => a.key === area)?.write
      ? user.role === "admin"
      : user.perms.has(`api.${area}.${level}` as Perm);
  const exchange: ExchangeArea[] = RESOURCES.filter((r) => apiPerm(r.area, "lesen")).map((r) => ({
    key: r.key,
    title: r.title,
    read: true,
    write: apiPerm(r.area, "schreiben"),
    upload: r.upload,
  }));
  const apiKeys = exchange.length
    ? await db.apiKey.findMany({ where: { userId: user.id }, orderBy: [{ revokedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }], take: 30 })
    : [];
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const feedUrl = profile.calendarToken ? `${proto}://${host}/api/ical/${profile.calendarToken}.ics` : null;
  return (
    <div className="max-w-2xl">
      <PageHeader title={tr("Einstellungen")} description={user.loginName} />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader title={tr("Darstellung")} />
          <div className="flex flex-col gap-2 p-4">
            <ThemeSwitcher current={theme} />
            <p className="text-xs text-muted">{tr("Gilt für dieses Gerät.")}</p>
          </div>
        </Card>
        <Card>
          <CardHeader title={tr("Benachrichtigungen")} />
          <div className="p-4">
            <PushSettings publicKey={process.env.VAPID_PUBLIC_KEY ?? null} />
          </div>
        </Card>
        <Card>
          <CardHeader title={tr("Wetter")} />
          <div className="p-4">
            <WeatherForm city={profile.weatherCity} />
          </div>
        </Card>
        <Card>
          <CardHeader title={tr("Kalender-Abo")} />
          <div className="flex flex-col gap-3 p-4">
            <p className="text-sm text-muted">
              {tr("Abonniere deine Termine und die Geburtstage deiner Kontakte in Outlook, Apple oder Google Kalender. Die App aktualisiert das Abo selbst. Behandle den Link wie ein Passwort: Wer ihn kennt, sieht deine Termine.")}</p>
            <CalendarFeed url={feedUrl} />
          </div>
        </Card>
        {exchange.length > 0 && (
          <Card id="api">
            <CardHeader
              title={tr("API-Schlüssel")}
              action={
                <Link href="/api/docs" target="_blank" className={buttonClass("ghost", "sm")}>
                  <BookOpen className="size-4" /> {tr("API-Dokumentation")}
                </Link>
              }
            />
            <div className="flex flex-col gap-3 p-4">
              <p className="text-sm text-muted">
                {tr("Mit einem Schlüssel können andere Programme (z. B. Excel, Power Automate oder ein Skript) über die REST-API auf deine Daten zugreifen, mit genau deinen Rechten. Behandle ihn wie ein Passwort.")}
              </p>
              <ApiKeys
                canWrite={exchange.some((a) => a.write)}
                keys={apiKeys.map((k) => ({
                  id: k.id,
                  name: k.name,
                  prefix: k.prefix,
                  canWrite: k.canWrite,
                  expiresAt: k.expiresAt?.toISOString() ?? null,
                  lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
                  revokedAt: k.revokedAt?.toISOString() ?? null,
                  expired: !!k.expiresAt && k.expiresAt < new Date(),
                  createdAt: k.createdAt.toISOString(),
                }))}
              />
            </div>
          </Card>
        )}
        {exchange.length > 0 && (
          <Card>
            <CardHeader title={tr("Export und Import")} />
            <div className="flex flex-col gap-3 p-4">
              <p className="text-sm text-muted">
                {tr("Daten als CSV (für Excel) oder JSON herunterladen und wieder einlesen. Zeilen mit bekannter ID werden aktualisiert, alle anderen neu angelegt. Es gelten deine API-Rechte je Bereich.")}
              </p>
              <DataExchange areas={exchange} />
            </div>
          </Card>
        )}
        <Card>
          <CardHeader title={tr("Nachrichten")} />
          <div className="flex flex-col gap-3 p-4">
            <p className="text-sm text-muted">
              {tr("Welche Themen sollen auf der Übersicht erscheinen? Quellen sind die offenen Nachrichten-Feeds von tagesschau.de und Deutschlandfunk. Ohne Auswahl wird der Bereich ausgeblendet.")}</p>
            <NewsForm selected={profile.newsTopics} />
          </div>
        </Card>
        <Card>
          <CardHeader title={tr("Profil")} />
          <div className="p-4">
            <ProfileForm
              values={{
                name: user.name,
                position: profile.position ?? "",
                phone: profile.phone ?? "",
                mobile: profile.mobile ?? "",
              }}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title={tr("Passwort ändern")} />
          <div className="p-4">
            <PasswordForm />
          </div>
        </Card>
      </div>
    </div>
  );
}
