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
import { Bell, CalendarDays, ChevronLeft, ChevronRight, Globe, MapPin, Plus, Users } from "lucide-react";
import { db } from "@/lib/db";
import { isGuest, requireUser } from "@/lib/session";
import { canSeeEvent } from "@/server/access";
import { buttonClass, Card, CardHeader, EmptyState, PageHeader, cn } from "@/components/ui";
import { fmt, relativeDay } from "@/lib/format";
import { reminderLabel } from "@/lib/reminders";

export const metadata = { title: "Kalender" };

const weekdays = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function parseDay(v: unknown) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = parse(v, "yyyy-MM-dd", new Date());
  return isNaN(d.getTime()) ? null : d;
}

export default async function CalendarPage({ searchParams }: PageProps<"/kalender">) {
  const user = await requireUser();
  const sp = await searchParams;
  const selected = parseDay(sp.tag) ?? startOfDay(new Date());
  const month = parseDay(typeof sp.monat === "string" ? `${sp.monat}-01` : null) ?? startOfMonth(selected);

  const gridStart = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const events = await db.event.findMany({
    where: { AND: [canSeeEvent(user), { start: { lte: gridEnd } }, { end: { gte: gridStart } }] },
    include: { owner: { select: { name: true } } },
    orderBy: [{ allDay: "desc" }, { start: "asc" }],
  });

  const eventsOn = (day: Date) =>
    events.filter((e) => e.start <= endOfDay(day) && e.end >= startOfDay(day));
  const selectedEvents = eventsOn(selected);

  const guest = isGuest(user);
  const monthParam = (d: Date) => fmt(d, "yyyy-MM");
  const dayHref = (d: Date) => `/kalender?tag=${fmt(d, "yyyy-MM-dd")}${isSameMonth(d, month) ? `&monat=${monthParam(month)}` : ""}`;

  return (
    <>
      <PageHeader
        title="Kalender"
        description={guest ? "Als Gast siehst du alle öffentlichen Termine." : undefined}
        action={
          !guest && <Link href={`/kalender/neu?datum=${fmt(selected, "yyyy-MM-dd")}`} className={buttonClass()}>
            <Plus className="size-4" /> Neuer Termin
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* Monatsansicht */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-lg font-semibold">{fmt(month, "MMMM yyyy")}</h2>
            <div className="flex items-center gap-1">
              <Link href={`/kalender?monat=${monthParam(subMonths(month, 1))}&tag=${fmt(selected, "yyyy-MM-dd")}`} className={buttonClass("ghost", "sm")} aria-label="Vorheriger Monat">
                <ChevronLeft className="size-4" />
              </Link>
              <Link href="/kalender" className={buttonClass("secondary", "sm")}>
                Heute
              </Link>
              <Link href={`/kalender?monat=${monthParam(addMonths(month, 1))}&tag=${fmt(selected, "yyyy-MM-dd")}`} className={buttonClass("ghost", "sm")} aria-label="Nächster Monat">
                <ChevronRight className="size-4" />
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-7 border-b border-border text-center text-xs font-medium text-muted">
            {weekdays.map((w) => (
              <div key={w} className="py-2">{w}</div>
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
                      <span key={e.id} className="size-1.5 rounded-full bg-accent" />
                    ))}
                  </span>
                  <span className="hidden flex-col gap-0.5 sm:flex">
                    {dayEvents.slice(0, 3).map((e) => (
                      <span key={e.id} className="truncate rounded bg-accent-soft px-1 text-[11px] text-accent">
                        {!e.allDay && isSameDay(e.start, day) && `${fmt(e.start, "HH:mm")} `}
                        {e.title}
                      </span>
                    ))}
                    {dayEvents.length > 3 && <span className="px-1 text-[11px] text-muted">+{dayEvents.length - 3} weitere</span>}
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
              !guest && <Link href={`/kalender/neu?datum=${fmt(selected, "yyyy-MM-dd")}`} className={buttonClass("ghost", "sm")} aria-label="Termin an diesem Tag anlegen">
                <Plus className="size-4" />
              </Link>
            }
          />
          {selectedEvents.length === 0 ? (
            <EmptyState icon={<CalendarDays className="size-7" />} title="Keine Termine" />
          ) : (
            <ul className="divide-y divide-border">
              {selectedEvents.map((e) => (
                <li key={e.id}>
                  <Link href={`/kalender/${e.id}`} className="flex gap-3 px-4 py-3 hover:bg-surface-2">
                    <div className="w-12 shrink-0 text-sm text-muted">
                      {e.allDay ? "ganztags" : isSameDay(e.start, selected) ? fmt(e.start, "HH:mm") : "…"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium break-words">{e.title}</p>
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
                        {e.isPublic && (
                          <span className="inline-flex items-center gap-1">
                            <Globe className="size-3" />
                            öffentlich
                          </span>
                        )}
                        {e.ownerId !== user.id && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="size-3" />
                            {e.owner.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
