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
