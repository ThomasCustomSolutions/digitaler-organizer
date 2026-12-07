import { getT } from "@/server/i18n";
import Link from "next/link";
import { addDays, addMonths, addWeeks, subDays, getISOWeek, subWeeks, eachDayOfInterval, endOfDay, endOfMonth, endOfWeek, isSameDay, isSameMonth, isToday, parse, startOfDay, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { Bell, Cake, CalendarDays, ChevronLeft, ChevronRight, DoorOpen, EyeOff, FileText, Globe, MapPin, Plus, Repeat, Users, Video } from "lucide-react";
import { categoryOf, chipClass, dotClass } from "@/lib/categories";
import { recurrenceLabel } from "@/lib/recurrence";
import { buttonClass, Card, CardHeader, EmptyState, cn } from "@/components/ui";
import { reminderLabel } from "@/lib/reminders";
import { DayTimeline } from "@/components/day-timeline";
import { RoleBadge, RoleMark, type EventRole } from "@/components/event-role";

const weekdays = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function parseDay(v: unknown) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = parse(v, "yyyy-MM-dd", new Date());
  return isNaN(d.getTime()) ? null : d;
}

/** Ansichten: Tag (mit Uhrzeitleiste), Woche, 2 Wochen oder Monat. */
export const VIEWS = [
  { value: "tag", label: "Tag", weeks: -1 },
  { value: "woche", label: "Woche", weeks: 1 },
  { value: "2wochen", label: "2 Wochen", weeks: 2 },
  { value: "monat", label: "Monat", weeks: 0 },
] as const;
export type View = (typeof VIEWS)[number]["value"];

/** Liest ?tag=, ?monat= und ?ansicht= und liefert den sichtbaren Zeitraum. */
export function calendarRange(sp: Record<string, string | string[] | undefined>) {
  const selected = parseDay(sp.tag) ?? startOfDay(new Date());
  // Frühere 3-/4-Wochen-Ansichten (alte Links, Lesezeichen) landen bei 2 Wochen
  const wanted = sp.ansicht === "3wochen" || sp.ansicht === "4wochen" ? "2wochen" : sp.ansicht;
  const view = VIEWS.find((v) => v.value === wanted) ?? VIEWS[VIEWS.length - 1];
  if (view.weeks < 0)
    return { selected, month: startOfMonth(selected), gridStart: startOfDay(selected), gridEnd: endOfDay(selected), view: "tag" as View, weeks: -1 };
  if (view.weeks > 0) {
    const gridStart = startOfWeek(selected, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(addWeeks(gridStart, view.weeks - 1), { weekStartsOn: 1 });
    return { selected, month: startOfMonth(selected), gridStart, gridEnd, view: view.value as View, weeks: view.weeks };
  }
  const month = parseDay(typeof sp.monat === "string" ? `${sp.monat}-01` : null) ?? startOfMonth(selected);
  const gridStart = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  return { selected, month, gridStart, gridEnd, view: "monat" as View, weeks: 0 };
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
  category?: string | null;
  meetingUrl?: string | null;
  needsMinutes?: boolean;
  room?: { name: string } | null;
  /** Vom Nutzer ausgeblendet (nur sichtbar, wenn „Ausgeblendete zeigen“ an ist) */
  hidden?: boolean;
  /** Abweichendes Ziel, z. B. der Kontakt bei Geburtstagen */
  href?: string;
  birthday?: boolean;
  /** Meine Rolle: Organisator (selbst angelegt) oder Teilnehmer (eingeladen) */
  role?: EventRole;
};

/** Monatsansicht mit Tagesliste. Wird im Kalender und im öffentlichen Kalender genutzt. */
export async function MonthCalendar({
  events,
  range: { selected, month, gridStart, gridEnd, view, weeks },
  basePath,
  canCreate = false,
  linkEvents = true,
  currentUserId,
  extraParams = {},
  toolbar,
}: {
  events: CalendarEvent[];
  range: ReturnType<typeof calendarRange>;
  basePath: string;
  canCreate?: boolean;
  /** true: Termine verlinken auf die Detailseite. false: Beschreibung direkt anzeigen. */
  linkEvents?: boolean;
  currentUserId?: string;
  /** Zusätzliche Parameter, die in allen Links erhalten bleiben (z. B. ausgeblendet=1) */
  extraParams?: Record<string, string>;
  /** Zusätzliche Knöpfe in der Kopfzeile */
  toolbar?: React.ReactNode;
}) {
  const tr = await getT();
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const rows = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const eventsOn = (day: Date) => events.filter((e) => e.start <= endOfDay(day) && e.end >= startOfDay(day));
  const selectedEvents = eventsOn(selected);
  const monthParam = (d: Date) => tr.fmt(d, "yyyy-MM");
  /** Link mit allen aktuellen Einstellungen, einzelne Werte überschrieben */
  const href = (p: Record<string, string | undefined>) => {
    const all: Record<string, string | undefined> = { ...extraParams, ansicht: view === "monat" ? undefined : view, ...p };
    const q = new URLSearchParams(Object.entries(all).filter((e): e is [string, string] => !!e[1]));
    return `${basePath}${q.size ? `?${q}` : ""}`;
  };
  const dayHref = (d: Date) =>
    href({ tag: tr.fmt(d, "yyyy-MM-dd"), monat: view === "monat" && isSameMonth(d, month) ? monthParam(month) : undefined });
  const isWeekView = weeks > 0;
  const isDayView = weeks < 0;
  const maxChips = weeks === 1 ? 12 : weeks === 2 ? 6 : 3;
  const mobileChips = weeks === 1 ? 6 : weeks === 2 ? 4 : 2;
  const eventHref = (e: CalendarEvent) =>
    e.href ?? `/kalender/${e.id}${e.recurrence ? `?am=${encodeURIComponent(e.start.toISOString())}` : ""}`;
  const prev = isDayView
    ? href({ tag: tr.fmt(subDays(selected, 1), "yyyy-MM-dd") })
    : isWeekView
    ? href({ tag: tr.fmt(subWeeks(selected, weeks), "yyyy-MM-dd") })
    : href({ monat: monthParam(subMonths(month, 1)), tag: tr.fmt(selected, "yyyy-MM-dd") });
  const next = isDayView
    ? href({ tag: tr.fmt(addDays(selected, 1), "yyyy-MM-dd") })
    : isWeekView
    ? href({ tag: tr.fmt(addWeeks(selected, weeks), "yyyy-MM-dd") })
    : href({ monat: monthParam(addMonths(month, 1)), tag: tr.fmt(selected, "yyyy-MM-dd") });
  const kwFirst = getISOWeek(gridStart);
  const kwLast = getISOWeek(gridEnd);
  const heading = isDayView
    ? `${tr.fmt(selected, "EEEE, d. MMMM yyyy")} · ${tr("KW")} ${getISOWeek(selected)}`
    : isWeekView
    ? tr("KW {kwFirst}{v1} · {v2} – {v3}", { kwFirst, v1: kwLast !== kwFirst ? `–${kwLast}` : "", v2: tr.fmt(gridStart, isSameMonth(gridStart, gridEnd) ? "d." : "d. MMM"), v3: tr.fmt(gridEnd, "d. MMM yyyy") })
    : tr.fmt(month, "MMMM yyyy");

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* Monatsansicht */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-lg font-semibold">{heading}</h2>
          <div className="flex items-center gap-1">
            <Link href={prev} className={buttonClass("ghost", "sm")} aria-label={isDayView ? tr("Vorheriger Tag") : isWeekView ? tr("Zurück") : tr("Vorheriger Monat")}>
              <ChevronLeft className="size-4" />
            </Link>
            <Link href={href({})} className={buttonClass("secondary", "sm")}>
              {tr("Heute")}</Link>
            <Link href={next} className={buttonClass("ghost", "sm")} aria-label={isDayView ? tr("Nächster Tag") : isWeekView ? tr("Weiter") : tr("Nächster Monat")}>
              <ChevronRight className="size-4" />
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
          <nav aria-label={tr("Ansicht")} className="flex flex-wrap gap-1 rounded-lg bg-surface-2 p-0.5">
            {VIEWS.map((v) => (
              <Link
                key={v.value}
                href={href({ ansicht: v.value === "monat" ? undefined : v.value, tag: tr.fmt(selected, "yyyy-MM-dd"), monat: undefined })}
                aria-current={v.value === view ? "page" : undefined}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition",
                  v.value === view ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
                )}
              >
                {/* „Tag“ heißt englisch klein „day“ (Einheit bei Erinnerungen), hier als Knopf groß */}
                {tr(v.label).replace(/^./, (c) => c.toUpperCase())}
              </Link>
            ))}
          </nav>
          {toolbar}
        </div>
        {isDayView ? (
          <DayTimeline day={selected} events={selectedEvents} tr={tr} canCreate={canCreate} linkEvents={linkEvents} />
        ) : (
        <>
        <div className="grid grid-cols-[2rem_repeat(7,minmax(0,1fr))] border-b border-border text-center text-xs font-medium text-muted sm:grid-cols-[2.5rem_repeat(7,minmax(0,1fr))]">
          <div className="py-2" title={tr("Kalenderwoche")}>
            {tr("KW")}
          </div>
          {weekdays.map((w) => (
            <div key={w} className="py-2">
              {tr(w)}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-[2rem_repeat(7,minmax(0,1fr))] sm:grid-cols-[2.5rem_repeat(7,minmax(0,1fr))]">
          {rows.map((week) => [
            <Link
              key={`kw-${week[0].toISOString()}`}
              href={href({ ansicht: "woche", tag: tr.fmt(week[0], "yyyy-MM-dd"), monat: undefined })}
              className="flex justify-center border-r border-b border-border bg-surface-2/40 pt-2 text-[11px] font-medium text-muted hover:text-accent"
              title={tr("Kalenderwoche {v0} als Woche anzeigen", { v0: getISOWeek(week[0]) })}
            >
              {getISOWeek(week[0])}
            </Link>,
            ...week.map((day) => {
            const dayEvents = eventsOn(day);
            const isSelected = isSameDay(day, selected);
            return (
              <div
                key={day.toISOString()}
                className={cn(
                  "relative flex min-h-14 flex-col gap-1 border-r border-b border-border p-1 text-left transition hover:bg-surface-2 sm:min-h-24 sm:p-1.5 [&:nth-child(8n)]:border-r-0",
                  weeks === 1 && "min-h-32 sm:min-h-72",
                  weeks === 2 && "sm:min-h-40",
                  !isWeekView && !isSameMonth(day, month) && "bg-surface-2/50 text-muted",
                  isSelected && "bg-accent-soft/60",
                )}
              >
                {/* Klick auf eine freie Stelle wählt den Tag; Termine darüber öffnen sich direkt */}
                <Link
                  prefetch={false}
                  href={dayHref(day)}
                  className="absolute inset-0 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                  aria-label={tr.fmt(day, "EEEE, d. MMMM yyyy")}
                  aria-current={isSelected ? "date" : undefined}
                />
                <span
                  className={cn(
                    "pointer-events-none relative grid size-6 place-items-center self-center rounded-full text-xs font-medium sm:self-start",
                    isToday(day) && "bg-accent text-accent-text",
                    isSelected && !isToday(day) && "ring-2 ring-accent",
                  )}
                >
                  {tr.fmt(day, isWeekView && (day.getDate() === 1 || day === week[0]) ? "d.M." : "d")}
                </span>
                {linkEvents ? (
                  <>
                    <span className="pointer-events-none relative hidden flex-col gap-0.5 sm:flex">
                      {dayEvents.slice(0, maxChips).map((e) => (
                        <Link
                          prefetch={false}
                          key={e.key}
                          href={eventHref(e)}
                          title={e.title}
                          data-event-chip
                          className={cn(
                            "pointer-events-auto block truncate rounded px-1 text-[11px] hover:brightness-95 hover:ring-1 hover:ring-current/30",
                            weeks === 1 && "py-0.5 text-xs whitespace-normal",
                            e.birthday ? "bg-warning-soft text-warning" : chipClass(e.category),
                            e.hidden && "opacity-50 line-through",
                          )}
                        >
                          {e.birthday && "🎂 "}
                          {e.role && <RoleMark role={e.role} tr={tr} className="mr-0.5 align-[-2px]" />}
                          {!e.allDay && isSameDay(e.start, day) && `${tr.fmt(e.start, "HH:mm")} `}
                          {e.title}
                        </Link>
                      ))}
                      {dayEvents.length > maxChips && (
                        <span className="px-1 text-[11px] text-muted">{tr("+{n} weitere", { n: dayEvents.length - maxChips })}</span>
                      )}
                    </span>
                    {/* Mobil: schmale Balken zum Antippen (Desktop-Variante steht davor) */}
                    <span className="pointer-events-none relative flex flex-col gap-0.5 sm:hidden">
                      {dayEvents.slice(0, mobileChips).map((e) => (
                        <Link
                          prefetch={false}
                          key={e.key}
                          href={eventHref(e)}
                          title={e.title}
                          data-event-chip
                          className={cn(
                            "pointer-events-auto block truncate rounded px-0.5 py-px text-[10px] leading-tight",
                            e.birthday ? "bg-warning-soft text-warning" : chipClass(e.category),
                            e.hidden && "opacity-50 line-through",
                          )}
                        >
                          {e.birthday && "🎂"}
                          {e.title}
                        </Link>
                      ))}
                      {dayEvents.length > mobileChips && (
                        <span className="text-center text-[10px] leading-tight text-muted">+{dayEvents.length - mobileChips}</span>
                      )}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="pointer-events-none relative flex flex-wrap justify-center gap-0.5 sm:hidden">
                      {dayEvents.slice(0, isWeekView ? 6 : 3).map((e) => (
                        <span key={e.key} className={cn("size-1.5 rounded-full", e.birthday ? "bg-warning" : dotClass(e.category))} />
                      ))}
                    </span>
                    <span className="pointer-events-none relative hidden flex-col gap-0.5 sm:flex">
                      {dayEvents.slice(0, maxChips).map((e) => (
                        <span
                          key={e.key}
                          title={e.title}
                          className={cn(
                            "truncate rounded px-1 text-[11px]",
                            weeks === 1 && "py-0.5 text-xs whitespace-normal",
                            e.birthday ? "bg-warning-soft text-warning" : chipClass(e.category),
                            e.hidden && "opacity-50 line-through",
                          )}
                        >
                          {e.birthday && "🎂 "}
                          {e.role && <RoleMark role={e.role} tr={tr} className="mr-0.5 align-[-2px]" />}
                          {!e.allDay && isSameDay(e.start, day) && `${tr.fmt(e.start, "HH:mm")} `}
                          {e.title}
                        </span>
                      ))}
                      {dayEvents.length > maxChips && (
                        <span className="px-1 text-[11px] text-muted">{tr("+{n} weitere", { n: dayEvents.length - maxChips })}</span>
                      )}
                    </span>
                  </>
                )}
              </div>
            );
            }),
          ])}
        </div>
        </>
        )}
      </Card>

      {/* Tagesliste */}
      <Card className="self-start">
        <CardHeader
          title={`${tr.relativeDay(selected)}${tr.relativeDay(selected).includes(",") ? "" : `, ${tr.fmt(selected, "d. MMMM")}`}`}
          action={
            canCreate && (
              <Link
                href={`/kalender/neu?datum=${tr.fmt(selected, "yyyy-MM-dd")}`}
                className={buttonClass("ghost", "sm")}
                aria-label={tr("Termin an diesem Tag anlegen")}
              >
                <Plus className="size-4" />
              </Link>
            )
          }
        />
        {selectedEvents.length === 0 ? (
          <EmptyState icon={<CalendarDays className="size-7" />} title={tr("Keine Termine")} />
        ) : (
          <ul className="divide-y divide-border">
            {selectedEvents.map((e) => {
              const content = (
                <>
                  <div className="w-16 shrink-0 text-sm text-muted">
                    {e.birthday ? (
                      <Cake className="size-4 text-warning" aria-label={tr("Geburtstag")} />
                    ) : e.allDay ? (
                      tr("ganztags")
                    ) : isSameDay(e.start, selected) ? (
                      tr.fmt(e.start, "HH:mm")
                    ) : (
                      "…"
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={cn("flex items-center gap-1.5 font-medium break-words", e.hidden && "text-muted line-through")}>
                      {categoryOf(e.category) && (
                        <span
                          className={cn("size-2.5 shrink-0 rounded-full", dotClass(e.category))}
                          title={tr(categoryOf(e.category)!.label)}
                        />
                      )}
                      {e.birthday ? tr("Geburtstag: {title}", { title: e.title }) : e.title}
                      {e.hidden && <EyeOff className="size-3.5 shrink-0" aria-label="ausgeblendet" />}
                    </p>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                      {!e.allDay && <span>{tr("bis")} {tr.fmt(e.end, isSameDay(e.start, e.end) ? "HH:mm" : "d.M. HH:mm")}</span>}
                      {e.location && e.location !== e.room?.name && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" />
                          {e.location}
                        </span>
                      )}
                      {e.room && (
                        <span className="inline-flex items-center gap-1">
                          <DoorOpen className="size-3" />
                          {e.room.name}
                        </span>
                      )}
                      {e.meetingUrl && (
                        <span className="inline-flex items-center gap-1">
                          <Video className="size-3" />
                          {tr("online")}
                        </span>
                      )}
                      {e.needsMinutes && (
                        <span className="inline-flex items-center gap-1">
                          <FileText className="size-3" />
                          {tr("Protokoll")}</span>
                      )}
                      {e.reminderMinutes !== null && (
                        <span className="inline-flex items-center gap-1">
                          <Bell className="size-3" />
                          {reminderLabel(e.reminderMinutes, tr)}
                        </span>
                      )}
                      {e.recurrence && (
                        <span className="inline-flex items-center gap-1">
                          <Repeat className="size-3" />
                          {recurrenceLabel(e.recurrence, e.start, tr)}
                        </span>
                      )}
                      {e.isPublic && (
                        <span className="inline-flex items-center gap-1">
                          <Globe className="size-3" />
                          {tr("öffentlich")}</span>
                      )}
                      {e.role && <RoleBadge role={e.role} tr={tr} owner={e.role === "participant" ? e.owner.name : undefined} />}
                      {currentUserId && !e.birthday && !e.role && e.ownerId !== currentUserId && (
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
                    <Link prefetch={false} href={eventHref(e)} className="flex gap-3 px-4 py-3 hover:bg-surface-2">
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
