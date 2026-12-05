import Link from "next/link";
import { Suspense } from "react";
import { addDays, endOfDay, startOfDay } from "date-fns";
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Snowflake, Sun, Sunrise } from "lucide-react";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { notHidden } from "@/server/hidden-events";
import { canSee, canSeeEvent } from "@/server/access";
import { birthdaysBetween } from "@/server/birthdays";
import { expandEvents, overlapsRange } from "@/lib/recurrence";
import { describeWeather, getWeather } from "@/server/weather";
import { Card } from "@/components/ui";
import { dateOnly, fmt } from "@/lib/format";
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

const plural = (n: number, one: string, many: string) => `${n === 0 ? "keine" : n} ${n === 1 ? one : many}`;

/** „Dein Tag“: kurze Zusammenfassung von heute plus Wetter, ganz oben auf dem Dashboard. */
export async function DayCard({ user, now, size = "l" }: { user: Actor; now: Date; size?: Size }) {
  const from = startOfDay(now);
  const to = endOfDay(now);
  const todos = can(user, "aufgaben.sehen");
  const openTodo = {
    status: { not: "ERLEDIGT" as const },
    list: canSee(user, "aufgaben"),
    OR: [{ assigneeId: user.id }, { assigneeId: null }],
  };
  const [raw, dueToday, overdue, birthdays] = await Promise.all([
    db.event.findMany({ where: { AND: [canSeeEvent(user), await notHidden(user.id), overlapsRange(from, to)] } }),
    todos ? db.todo.count({ where: { ...openTodo, dueDate: dateOnly(now) } }) : 0,
    todos ? db.todo.count({ where: { ...openTodo, dueDate: { lt: dateOnly(now) } } }) : 0,
    birthdaysBetween(user, from, to),
  ]);
  const events = expandEvents(raw, from, to).sort((a, b) => a.start.getTime() - b.start.getTime());
  const next = events.find((e) => !e.allDay && e.start >= now) ?? null;

  const parts = [`hast ${plural(events.length, "Termin", "Termine")}`];
  if (todos) parts.push(`musst ${plural(dueToday, "Aufgabe", "Aufgaben")} abschließen`);
  const sentence = `Du ${parts.join(" und ")}.`;

  return (
    <Card className="h-full overflow-hidden">
      <div className="grid h-full grid-cols-1 @2xl:grid-cols-[minmax(0,1fr)_auto]">
        <div className="p-4">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-medium tracking-wide text-accent uppercase">
            <Sunrise className="size-3.5" /> Dein Tag
          </p>
          <p className="text-lg font-medium">{sentence}</p>
          <div className="mt-1 space-y-0.5 text-sm text-muted">
            {next && (
              <p>
                Als Nächstes um {fmt(next.start, "HH:mm")} Uhr:{" "}
                <Link href={`/kalender/${next.id}?zurueck=uebersicht`} className="text-text hover:underline">
                  {next.title}
                </Link>
                {next.location && ` (${next.location})`}
              </p>
            )}
            {!next && events.length > 0 && <p>Für heute steht kein weiterer Termin mehr an.</p>}
            {birthdays.map((b) => (
              <p key={b.contactId}>
                🎂{" "}
                <Link href={`/kontakte/${b.contactId}`} className="text-text hover:underline">
                  {b.name}
                </Link>{" "}
                hat heute Geburtstag{b.age !== null && ` und wird ${b.age}`}.
              </p>
            ))}
            {overdue > 0 && (
              <p>
                <Link href="/aufgaben" className="text-danger hover:underline">
                  {overdue === 1 ? "1 Aufgabe ist" : `${overdue} Aufgaben sind`} überfällig.
                </Link>
              </p>
            )}
          </div>
        </div>
        <Suspense fallback={<div className="hidden w-64 @2xl:block" />}>
          <WeatherPart userId={user.id} days={size === "s" ? 0 : size === "m" ? 3 : 5} />
        </Suspense>
      </div>
    </Card>
  );
}

async function WeatherPart({ userId, days }: { userId: string; days: number }) {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { weatherCity: true, weatherLat: true, weatherLon: true },
  });
  if (!u?.weatherCity) return null;
  const w = await getWeather(u.weatherLat, u.weatherLon);
  if (!w) {
    return (
      <div className="border-t border-border p-4 text-sm text-muted @2xl:border-t-0 @2xl:border-l">
        Wetter für {u.weatherCity} gerade nicht erreichbar.
      </div>
    );
  }
  const cur = describeWeather(w.code);
  const CurIcon = ICONS[cur.icon];
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-border bg-surface-2/50 p-4 @2xl:border-t-0 @2xl:border-l">
      <Link href="/einstellungen" className="flex items-center gap-3" title="Ort in den Einstellungen ändern">
        <CurIcon className="size-9 text-accent" />
        <div>
          <p className="text-2xl leading-none font-semibold">{w.temp}°</p>
          <p className="text-xs text-muted">
            {u.weatherCity}, {cur.label}
          </p>
        </div>
      </Link>
      {days > 0 && (
      <ul className="flex gap-4 text-center text-xs">
        {w.days.slice(0, days).map((d, i) => {
          const info = describeWeather(d.code);
          const Icon = ICONS[info.icon];
          const label = i === 0 ? "Heute" : i === 1 ? "Morgen" : fmt(addDays(new Date(), i), "EEE");
          return (
            <li key={d.date} title={info.label}>
              <p className="text-muted">{label}</p>
              <Icon className="mx-auto my-1 size-5" />
              <p>
                {d.min}° / <span className="font-medium">{d.max}°</span>
              </p>
              {d.rain != null && <p className="text-muted">{d.rain} % Regen</p>}
            </li>
          );
        })}
      </ul>
      )}
    </div>
  );
}
