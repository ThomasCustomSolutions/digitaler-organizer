import { getT } from "@/server/i18n";
import Link from "next/link";
import { addDays, endOfDay, startOfDay } from "date-fns";
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Snowflake, Sun, Sunrise } from "lucide-react";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { notHidden } from "@/server/hidden-events";
import { canSee, canSeeEvent } from "@/server/access";
import { birthdaysBetween } from "@/server/birthdays";
import { expandEvents, overlapsRange } from "@/lib/recurrence";
import { describeWeather, getWeather, isFresh } from "@/server/weather";
import { Card } from "@/components/ui";
import { dateOnly } from "@/lib/format";
import type { Size } from "@/lib/dashboard";

const ICONS = {
  sun: Sun,
  "cloud-sun": CloudSun,
  cloud: Cloud,
  fog: CloudFog,
  rain: CloudRain,
  snow: Snowflake,
  storm: CloudLightning,
};

const plural = (n: number, one: string, many: string, none: string) => (n === 0 ? none : `${n} ${n === 1 ? one : many}`);

/** „Dein Tag“: kurze Zusammenfassung von heute, ganz oben auf dem Dashboard (Wetter ist ein eigener Bereich). */
export async function DayCard({ user, now }: { user: Actor; now: Date }) {
  const tr = await getT();
  const from = startOfDay(now);
  const to = endOfDay(now);
  const todos = can(user, "aufgaben.sehen");
  const openTodo = {
    status: { not: "ERLEDIGT" as const },
    list: canSee(user, "aufgaben"),
    OR: [{ assignees: { some: { userId: user.id } } }, { assignees: { none: {} } }],
  };
  const [raw, dueToday, overdue, birthdays] = await Promise.all([
    db.event.findMany({ where: { AND: [canSeeEvent(user), await notHidden(user.id), overlapsRange(from, to)] } }),
    todos ? db.todo.count({ where: { ...openTodo, dueDate: dateOnly(now) } }) : 0,
    // Überfällig: wie die Kachel und „Aufgaben → Alle Listen → Überfällig“
    todos
      ? db.todo.count({ where: { status: { not: "ERLEDIGT" }, list: canSee(user, "aufgaben"), dueDate: { lt: dateOnly(now) } } })
      : 0,
    birthdaysBetween(user, from, to),
  ]);
  const events = expandEvents(raw, from, to).sort((a, b) => a.start.getTime() - b.start.getTime());
  const next = events.find((e) => !e.allDay && e.start >= now) ?? null;

  const parts = [tr("hast {events}", { events: plural(events.length, tr("Termin|Anzahl"), tr("Termine|Anzahl"), tr("keine Termine")) })];
  if (todos) parts.push(tr("musst {todos} abschließen", { todos: plural(dueToday, tr("Aufgabe|Anzahl"), tr("Aufgaben|Anzahl"), tr("keine Aufgaben")) }));
  const sentence = tr("Du {v0}.", { v0: parts.join(tr(" und ")) });

  return (
    <Card className="h-full overflow-hidden">
        <div className="p-4">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-medium tracking-wide text-accent uppercase">
            <Sunrise className="size-3.5" /> {tr("Dein Tag")}</p>
          <p className="text-lg font-medium">{sentence}</p>
          <div className="mt-1 space-y-0.5 text-sm text-muted">
            {next && (
              <p>
                {tr("Als Nächstes um {time} Uhr:", { time: tr.fmt(next.start, "HH:mm") })}{" "}
                <Link prefetch={false} href={`/kalender/${next.id}?zurueck=uebersicht`} className="text-text hover:underline">
                  {next.title}
                </Link>
                {next.location && ` (${next.location})`}
              </p>
            )}
            {!next && events.length > 0 && <p>{tr("Für heute steht kein weiterer Termin mehr an.")}</p>}
            {birthdays.map((b) => (
              <p key={b.contactId}>
                🎂{" "}
                <Link prefetch={false} href={b.href} className="text-text hover:underline">
                  {b.name}
                </Link>{" "}
                {tr("hat heute Geburtstag")}{b.age !== null && tr(" und wird {age}", { age: b.age })}.
              </p>
            ))}
            {overdue > 0 && (
              <p>
                <Link href="/aufgaben?liste=alle&filter=ueberfaellig" className="text-danger hover:underline">
                  {overdue === 1 ? tr("1 Aufgabe ist überfällig.") : tr("{overdue} Aufgaben sind überfällig.", { overdue })}
                </Link>
              </p>
            )}
          </div>
        </div>
    </Card>
  );
}

/** Wetter als eigener Bereich der Übersicht: aktuell plus Ausblick (klein 0, mittel 3, groß 5 Tage). */
export async function WeatherCard({ userId, size = "m" }: { userId: string; size?: Size }) {
  const days = size === "s" ? 0 : size === "m" ? 3 : 5;
  const tr = await getT();
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { weatherCity: true, weatherLat: true, weatherLon: true },
  });
  if (!u?.weatherCity) return null;
  const w = await getWeather(u.weatherLat, u.weatherLon);
  if (!w) {
    return (
      <Card className="h-full p-4 text-sm text-muted">
        {tr("Wetter für")}{" "}{u.weatherCity} {tr("gerade nicht erreichbar.")}</Card>
    );
  }
  const cur = describeWeather(w.code);
  const CurIcon = ICONS[cur.icon];
  return (
    <Card className="flex h-full flex-wrap items-center gap-x-6 gap-y-3 p-4">
      <Link href="/einstellungen" className="flex items-center gap-3" title={tr("Ort in den Einstellungen ändern")}>
        <CurIcon className="size-9 text-accent" />
        <div>
          <p className="text-2xl leading-none font-semibold">{w.temp}°</p>
          <p className="text-xs text-muted">
            {u.weatherCity}, {tr(cur.label)}
          </p>
          {!isFresh(w) && (
            <p className="text-xs text-muted" title={tr("Der Wetterdienst ist gerade nicht erreichbar, angezeigt werden die letzten Daten.")}>
              {tr("Stand")} {tr.fmt(new Date(w.at), new Date(w.at).toDateString() === new Date().toDateString() ? "HH:mm" : "d.M. HH:mm")}
            </p>
          )}
        </div>
      </Link>
      {days > 0 && (
      <ul className="flex gap-4 text-center text-xs">
        {w.days.slice(0, days).map((d, i) => {
          const info = describeWeather(d.code);
          const Icon = ICONS[info.icon];
          const label = i === 0 ? tr("Heute") : i === 1 ? tr("Morgen") : tr.fmt(addDays(new Date(), i), "EEE");
          return (
            <li key={d.date} title={tr(info.label)}>
              <p className="text-muted">{label}</p>
              <Icon className="mx-auto my-1 size-5" />
              <p>
                {d.min}° / <span className="font-medium">{d.max}°</span>
              </p>
              {d.rain != null && <p className="text-muted">{d.rain} {tr("% Regen")}</p>}
            </li>
          );
        })}
      </ul>
      )}
    </Card>
  );
}
