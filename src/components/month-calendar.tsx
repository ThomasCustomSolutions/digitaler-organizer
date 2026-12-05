import Link from "next/link";
import {
  addMonths,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfWeek,
  isSameDay,
  isSameMonth,
  isToday,
  parse,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { Bell, Cake, CalendarDays, ChevronLeft, ChevronRight, Globe, MapPin, Plus, Repeat, Users } from "lucide-react";
import { recurrenceLabel } from "@/lib/recurrence";
import { buttonClass, Card, CardHeader, EmptyState, cn } from "@/components/ui";
import { fmt, relativeDay } from "@/lib/format";
import { reminderLabel } from "@/lib/reminders";

const weekdays = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function parseDay(v: unknown) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = parse(v, "yyyy-MM-dd", new Date());
  return isNaN(d.getTime()) ? null : d;
}

/** Liest ?tag= und ?monat= und liefert den sichtbaren Zeitraum der Monatsansicht. */
export function calendarRange(sp: Record<string, string | string[] | undefined>) {
  const selected = parseDay(sp.tag) ?? startOfDay(new Date());
  const month = parseDay(typeof sp.monat === "string" ? `${sp.monat}-01` : null) ?? startOfMonth(selected);
  const gridStart = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  return { selected, month, gridStart, gridEnd };
}

export type CalendarEvent = {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  start: Date;
  end: Date;
  allDay: boolean;
  isPublic: boolean;
  recurrence: string | null;
  reminderMinutes: number | null;
  /** Eindeutig pro Vorkommen (Serien haben mehrere mit derselben id) */
  key: string;
  ownerId: string;
  owner: { name: string };
  /** Abweichendes Ziel, z. B. der Kontakt bei Geburtstagen */
  href?: string;
  birthday?: boolean;
};

/** Monatsansicht mit Tagesliste. Wird im Kalender und im öffentlichen Kalender genutzt. */
export function MonthCalendar({
  events,
  range: { selected, month, gridStart, gridEnd },
  basePath,
  canCreate = false,
  linkEvents = true,
  currentUserId,
}: {
  events: CalendarEvent[];
  range: ReturnType<typeof calendarRange>;
  basePath: string;
  canCreate?: boolean;
  /** true: Termine verlinken auf die Detailseite. false: Beschreibung direkt anzeigen. */
  linkEvents?: boolean;
  currentUserId?: string;
}) {
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const eventsOn = (day: Date) => events.filter((e) => e.start <= endOfDay(day) && e.end >= startOfDay(day));
  const selectedEvents = eventsOn(selected);
  const monthParam = (d: Date) => fmt(d, "yyyy-MM");
  const dayHref = (d: Date) =>
    `${basePath}?tag=${fmt(d, "yyyy-MM-dd")}${isSameMonth(d, month) ? `&monat=${monthParam(month)}` : ""}`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* Monatsansicht */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-lg font-semibold">{fmt(month, "MMMM yyyy")}</h2>
          <div className="flex items-center gap-1">
            <Link
              href={`${basePath}?monat=${monthParam(subMonths(month, 1))}&tag=${fmt(selected, "yyyy-MM-dd")}`}
              className={buttonClass("ghost", "sm")}
              aria-label="Vorheriger Monat"
            >
              <ChevronLeft className="size-4" />
            </Link>
            <Link href={basePath} className={buttonClass("secondary", "sm")}>
              Heute
            </Link>
            <Link
              href={`${basePath}?monat=${monthParam(addMonths(month, 1))}&tag=${fmt(selected, "yyyy-MM-dd")}`}
              className={buttonClass("ghost", "sm")}
              aria-label="Nächster Monat"
            >
              <ChevronRight className="size-4" />
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-7 border-b border-border text-center text-xs font-medium text-muted">
          {weekdays.map((w) => (
            <div key={w} className="py-2">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const dayEvents = eventsOn(day);
            const isSelected = isSameDay(day, selected);
            return (
              <Link
                key={day.toISOString()}
                href={dayHref(day)}
                className={cn(
                  "flex min-h-14 flex-col gap-1 border-r border-b border-border p-1 text-left transition hover:bg-surface-2 sm:min-h-24 sm:p-1.5 [&:nth-child(7n)]:border-r-0",
                  !isSameMonth(day, month) && "bg-surface-2/50 text-muted",
                  isSelected && "bg-accent-soft/60",
                )}
              >
                <span
                  className={cn(
                    "grid size-6 place-items-center self-center rounded-full text-xs font-medium sm:self-start",
                    isToday(day) && "bg-accent text-accent-text",
                    isSelected && !isToday(day) && "ring-2 ring-accent",
                  )}
                >
                  {fmt(day, "d")}
                </span>
                {/* Mobil: Punkte, Desktop: Titel */}
                <span className="flex flex-wrap justify-center gap-0.5 sm:hidden">
                  {dayEvents.slice(0, 3).map((e) => (
                    <span key={e.key} className={cn("size-1.5 rounded-full", e.birthday ? "bg-warning" : "bg-accent")} />
                  ))}
                </span>
                <span className="hidden flex-col gap-0.5 sm:flex">
                  {dayEvents.slice(0, 3).map((e) => (
                    <span
                      key={e.key}
                      className={cn(
                        "truncate rounded px-1 text-[11px]",
                        e.birthday ? "bg-warning-soft text-warning" : "bg-accent-soft text-accent",
                      )}
                    >
                      {e.birthday && "🎂 "}
                      {!e.allDay && isSameDay(e.start, day) && `${fmt(e.start, "HH:mm")} `}
                      {e.title}
                    </span>
                  ))}
                  {dayEvents.length > 3 && (
                    <span className="px-1 text-[11px] text-muted">+{dayEvents.length - 3} weitere</span>
                  )}
                </span>
              </Link>
            );
          })}
        </div>
      </Card>

      {/* Tagesliste */}
      <Card className="self-start">
        <CardHeader
          title={`${relativeDay(selected)}${relativeDay(selected).includes(",") ? "" : `, ${fmt(selected, "d. MMMM")}`}`}
          action={
            canCreate && (
              <Link
                href={`/kalender/neu?datum=${fmt(selected, "yyyy-MM-dd")}`}
                className={buttonClass("ghost", "sm")}
                aria-label="Termin an diesem Tag anlegen"
              >
                <Plus className="size-4" />
              </Link>
            )
          }
        />
        {selectedEvents.length === 0 ? (
          <EmptyState icon={<CalendarDays className="size-7" />} title="Keine Termine" />
        ) : (
          <ul className="divide-y divide-border">
            {selectedEvents.map((e) => {
              const content = (
                <>
                  <div className="w-16 shrink-0 text-sm text-muted">
                    {e.birthday ? (
                      <Cake className="size-4 text-warning" aria-label="Geburtstag" />
                    ) : e.allDay ? (
                      "ganztags"
                    ) : isSameDay(e.start, selected) ? (
                      fmt(e.start, "HH:mm")
                    ) : (
                      "…"
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words">{e.birthday ? `Geburtstag: ${e.title}` : e.title}</p>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                      {!e.allDay && <span>bis {fmt(e.end, isSameDay(e.start, e.end) ? "HH:mm" : "d.M. HH:mm")}</span>}
                      {e.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" />
                          {e.location}
                        </span>
                      )}
                      {e.reminderMinutes !== null && (
                        <span className="inline-flex items-center gap-1">
                          <Bell className="size-3" />
                          {reminderLabel(e.reminderMinutes)}
                        </span>
                      )}
                      {e.recurrence && (
                        <span className="inline-flex items-center gap-1">
                          <Repeat className="size-3" />
                          {recurrenceLabel(e.recurrence)}
                        </span>
                      )}
                      {e.isPublic && (
                        <span className="inline-flex items-center gap-1">
                          <Globe className="size-3" />
                          öffentlich
                        </span>
                      )}
                      {currentUserId && !e.birthday && e.ownerId !== currentUserId && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="size-3" />
                          {e.owner.name}
                        </span>
                      )}
                    </div>
                    {!linkEvents && e.description && (
                      <p className="mt-1 text-sm whitespace-pre-wrap text-muted">{e.description}</p>
                    )}
                  </div>
                </>
              );
              return (
                <li key={e.key}>
                  {linkEvents ? (
                    <Link href={e.href ?? `/kalender/${e.id}`} className="flex gap-3 px-4 py-3 hover:bg-surface-2">
                      {content}
                    </Link>
                  ) : (
                    <div className="flex gap-3 px-4 py-3">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
