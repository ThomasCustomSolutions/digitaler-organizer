import { getT } from "@/server/i18n";
import { cookies, headers } from "next/headers";
import { requireUser } from "@/lib/session";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { hasRealEmail } from "@/lib/login-name";
import { EmailForm, PasswordForm, ProfileForm } from "./forms";
import { privateOf, profileSelect, profileValues } from "@/server/profile";
import { PushSettings } from "./push-settings";
import { NewsForm } from "./news-form";
import { WeatherForm } from "./weather-form";
import { CalendarFeed } from "./calendar-feed";
import { ApiKeys } from "./api-keys";
import { DataExchange, type ExchangeArea } from "./data-exchange";
import Link from "next/link";
import { Bell, BookOpen, CalendarDays, Database, LayoutDashboard, Palette, UserRound } from "lucide-react";
import { buttonClass, cn } from "@/components/ui";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { API_AREAS, type Perm } from "@/lib/permissions";
import { RESOURCES } from "@/server/api/resources";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Einstellungen") };
}

export default async function SettingsPage({ searchParams }: PageProps<"/einstellungen">) {
  const tr = await getT();
  const user = await requireUser();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const profile = await db.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { ...profileSelect, newsTopics: true, weatherCity: true, calendarToken: true },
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
    write: !r.readOnly && apiPerm(r.area, "schreiben"),
    upload: r.upload,
  }));
  const apiKeys = exchange.length && (await searchParams).bereich === "daten"
    ? await db.apiKey.findMany({ where: { userId: user.id }, orderBy: [{ revokedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }], take: 30 })
    : [];
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const feedUrl = profile.calendarToken ? `${proto}://${host}/api/ical/${profile.calendarToken}.ics` : null;
  // Kategorien links (am Handy oben als Leiste), Adresse ?bereich=…
  const sections = [
    { key: "konto", label: tr("Konto"), hint: tr("Profil und Passwort"), icon: UserRound },
    { key: "darstellung", label: tr("Darstellung"), hint: tr("Farbschema und Sprache"), icon: Palette },
    { key: "uebersicht", label: tr("Übersicht"), hint: tr("Wetter und Nachrichten"), icon: LayoutDashboard },
    { key: "benachrichtigungen", label: tr("Benachrichtigungen"), hint: tr("Push-Erinnerungen"), icon: Bell },
    { key: "kalender", label: tr("Kalender"), hint: tr("Kalender-Abo"), icon: CalendarDays },
    ...(exchange.length > 0 ? [{ key: "daten", label: tr("Daten und API"), hint: tr("API, Export, Import"), icon: Database }] : []),
  ] as const;
  type SectionKey = (typeof sections)[number]["key"];
  const wanted = (await searchParams).bereich;
  const section: SectionKey = sections.find((x) => x.key === wanted)?.key ?? "konto";
  const active = sections.find((x) => x.key === section)!;

  return (
    <div className="max-w-5xl">
      <PageHeader title={tr("Einstellungen")} description={`${tr("Profil, Darstellung und Zugänge")} · ${user.loginName}`} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav
          aria-label={tr("Kategorien")}
          className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:sticky lg:top-20 lg:mx-0 lg:flex-col lg:self-start lg:gap-0.5 lg:overflow-visible lg:px-0"
        >
          {sections.map((x) => {
            const Icon = x.icon;
            const on = x.key === section;
            return (
              <Link
                key={x.key}
                href={`/einstellungen?bereich=${x.key}`}
                replace
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm",
                  on ? "bg-accent-soft font-medium text-accent" : "bg-surface text-text hover:bg-surface-2 lg:bg-transparent",
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span className="flex min-w-0 flex-col">
                  <span>{x.label}</span>
                  <span className={cn("hidden truncate text-xs font-normal lg:block", on ? "text-accent/80" : "text-muted")}>{x.hint}</span>
                </span>
              </Link>
            );
          })}
        </nav>

        <section aria-label={active.label} className="flex min-w-0 max-w-2xl flex-col gap-6">
          {section === "konto" && (
            <>
              <Card>
                <CardHeader title={tr("Profil")} />
                <div className="p-4">
                  <ProfileForm values={profileValues(profile)} privateFields={privateOf(profile)} needsReview={profile.nameNeedsReview} />
                </div>
              </Card>
              <Card id="email">
                <CardHeader title={tr("E-Mail-Adresse ändern")} />
                <div className="p-4">
                  <EmailForm current={hasRealEmail(user.email) ? user.email : ""} username={user.username} />
                </div>
              </Card>
              <Card>
                <CardHeader title={tr("Passwort ändern")} />
                <div className="p-4">
                  <PasswordForm />
                </div>
              </Card>
            </>
          )}

          {section === "darstellung" && (
            <>
              <Card>
                <CardHeader title={tr("Farbschema")} />
                <div className="flex flex-col gap-2 p-4">
                  <ThemeSwitcher current={theme} />
                  <p className="text-xs text-muted">{tr("Gilt für dieses Gerät.")}</p>
                </div>
              </Card>
              <Card>
                <CardHeader title={tr("Sprache")} />
                <div className="flex flex-col gap-2 p-4">
                  <div className="w-fit">
                    <LocaleSwitcher />
                  </div>
                  <p className="text-xs text-muted">{tr("Wird in deinem Konto gespeichert und gilt auf allen Geräten.")}</p>
                </div>
              </Card>
            </>
          )}

          {section === "uebersicht" && (
            <>
              <Card>
                <CardHeader title={tr("Wetter")} />
                <div className="p-4">
                  <WeatherForm city={profile.weatherCity} />
                </div>
              </Card>
              <Card>
                <CardHeader title={tr("Nachrichten")} />
                <div className="flex flex-col gap-3 p-4">
                  <p className="text-sm text-muted">
                    {tr("Welche Themen sollen auf der Übersicht erscheinen? Quellen sind die offenen Nachrichten-Feeds von tagesschau.de und Deutschlandfunk. Ohne Auswahl wird der Bereich ausgeblendet.")}</p>
                  <NewsForm selected={profile.newsTopics} />
                </div>
              </Card>
              <p className="text-sm text-muted">
                {tr("Welche Bereiche die Übersicht zeigt und wie groß sie sind, stellst du direkt auf der Übersicht ein:")}{" "}
                <Link href="/" className="text-accent hover:underline">{tr("Übersicht öffnen")}</Link>
              </p>
            </>
          )}

          {section === "benachrichtigungen" && (
            <Card>
              <CardHeader title={tr("Benachrichtigungen")} />
              <div className="p-4">
                <PushSettings publicKey={process.env.VAPID_PUBLIC_KEY ?? null} />
              </div>
            </Card>
          )}

          {section === "kalender" && (
            <Card>
              <CardHeader title={tr("Kalender-Abo")} />
              <div className="flex flex-col gap-3 p-4">
                <p className="text-sm text-muted">
                  {tr("Abonniere deine Termine und die Geburtstage deiner Kontakte in Outlook, Apple oder Google Kalender. Die App aktualisiert das Abo selbst. Behandle den Link wie ein Passwort: Wer ihn kennt, sieht deine Termine.")}</p>
                <CalendarFeed url={feedUrl} />
              </div>
            </Card>
          )}

          {section === "daten" && (
            <>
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
              <Card>
                <CardHeader title={tr("Export und Import")} />
                <div className="flex flex-col gap-3 p-4">
                  <p className="text-sm text-muted">
                    {tr("Daten als CSV (für Excel) oder JSON herunterladen und wieder einlesen. Zeilen mit bekannter ID werden aktualisiert, alle anderen neu angelegt. Es gelten deine API-Rechte je Bereich.")}
                  </p>
                  <DataExchange areas={exchange} />
                </div>
              </Card>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
