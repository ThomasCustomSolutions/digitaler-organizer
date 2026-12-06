import Link from "next/link";
import { endOfDay, isToday, startOfDay } from "date-fns";
import { DoorOpen, MapPin, Plus, Video } from "lucide-react";
import type { Tr } from "@/lib/i18n";
import { chipClass } from "@/lib/categories";
import { cn } from "@/components/ui";
import type { CalendarEvent } from "@/components/month-calendar";
import { RoleMark } from "@/components/event-role";
import { NowLine, ScrollToHour } from "@/components/day-timeline-client";

const HOUR = 48; // Pixel pro Stunde

type Placed = { e: CalendarEvent; top: number; height: number; col: number; cols: number };

/**
 * Termine nebeneinander anordnen, wenn sie sich überschneiden (wie in Outlook):
 * Gruppen überlappender Termine teilen sich die Breite in Spalten.
 */
function layout(events: CalendarEvent[], day: Date): Placed[] {
  const from = startOfDay(day).getTime();
  const to = endOfDay(day).getTime();
  const items = events
    .map((e) => {
      const s = Math.max(e.start.getTime(), from);
      // Mindestens 15 Minuten hoch, damit kurze Termine anklickbar bleiben
      const en = Math.min(Math.max(e.end.getTime(), s + 15 * 60_000), to);
      return { e, s, en };
    })
    .sort((a, b) => a.s - b.s || b.en - a.en);
  const out: Placed[] = [];
  let group: Placed[] = [];
  let colEnds: number[] = [];
  let groupEnd = 0;
  const flush = () => {
    group.forEach((g) => (g.cols = colEnds.length));
    group = [];
    colEnds = [];
  };
  for (const it of items) {
    if (group.length && it.s >= groupEnd) flush();
    let col = colEnds.findIndex((end) => end <= it.s);
    if (col < 0) col = colEnds.push(0) - 1;
    colEnds[col] = it.en;
    const p: Placed = {
      e: it.e,
      top: ((it.s - from) / 3_600_000) * HOUR,
      height: Math.max(((it.en - it.s) / 3_600_000) * HOUR, 22),
      col,
      cols: 1,
    };
    group.push(p);
    out.push(p);
    groupEnd = group.length === 1 ? it.en : Math.max(groupEnd, it.en);
  }
  flush();
  return out;
}

/** Tagesansicht mit Uhrzeitleiste links; ganztägige Termine stehen oben. */
export function DayTimeline({
  day,
  events,
  tr,
  canCreate,
  linkEvents,
}: {
  day: Date;
  events: CalendarEvent[];
  tr: Tr;
  canCreate: boolean;
  linkEvents: boolean;
}) {
  const dayStart = startOfDay(day);
  const dayEnd = endOfDay(day);
  // Ganztägig oder über den ganzen Tag (mehrtägig): oben in die Leiste
  const isBanner = (e: CalendarEvent) => e.allDay || (e.start <= dayStart && e.end >= dayEnd);
  const banner = events.filter(isBanner);
  const timed = layout(events.filter((e) => !isBanner(e)), day);
  const first = timed.length ? Math.floor(timed[0].top / HOUR) : 8;
  const scrollHour = Math.max(0, Math.min(first, 8) - 1);
  const dateStr = tr.fmt(day, "yyyy-MM-dd");
  const href = (e: CalendarEvent) => e.href ?? `/kalender/${e.id}${e.recurrence ? `?am=${encodeURIComponent(e.start.toISOString())}` : ""}`;

  return (
    <div>
      {banner.length > 0 && (
        <div className="flex flex-col gap-1 border-b border-border px-3 py-2">
          {banner.map((e) => (
            <Link
              prefetch={false}
              key={e.key}
              href={linkEvents ? href(e) : "#"}
              className={cn("flex items-center gap-1.5 truncate rounded px-2 py-1 text-xs", e.birthday ? "bg-warning-soft text-warning" : chipClass(e.category))}
            >
              {e.birthday && "🎂 "}
              <RoleMark role={e.role} tr={tr} />
              <span className="truncate font-medium">{e.title}</span>
              <span className="ml-auto shrink-0 text-muted">{tr("ganztags")}</span>
            </Link>
          ))}
        </div>
      )}
      <ScrollToHour hour={scrollHour} hourHeight={HOUR} className="relative max-h-[70vh] overflow-y-auto overscroll-contain">
        <div className="relative grid grid-cols-[3.5rem_minmax(0,1fr)]" style={{ height: 24 * HOUR }}>
          {/* Uhrzeitleiste */}
          <div className="relative border-r border-border">
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-muted tabular-nums" style={{ top: h * HOUR }}>
                {h > 0 && `${String(h).padStart(2, "0")}:00`}
              </div>
            ))}
          </div>
          <div className="relative">
            {/* Stundenraster; Klick auf eine Stunde legt dort einen Termin an */}
            {Array.from({ length: 24 }, (_, h) =>
              canCreate ? (
                <Link
                  prefetch={false}
                  key={h}
                  href={`/kalender/neu?datum=${dateStr}&zeit=${String(h).padStart(2, "0")}:00`}
                  className="group absolute inset-x-0 flex items-start justify-end border-t border-border/70 p-1 hover:bg-surface-2/60"
                  style={{ top: h * HOUR, height: HOUR }}
                  aria-label={tr("Termin um {zeit} Uhr anlegen", { zeit: `${h}:00` })}
                >
                  <Plus className="size-3.5 text-muted opacity-0 group-hover:opacity-100" />
                </Link>
              ) : (
                <div key={h} className="absolute inset-x-0 border-t border-border/70" style={{ top: h * HOUR, height: HOUR }} />
              ),
            )}
            {timed.map(({ e, top, height, col, cols }) => {
              const short = height < 40;
              const inner = (
                <>
                  <p className={cn("flex min-w-0 items-center gap-1 font-medium", short ? "truncate" : "")}>
                    <RoleMark role={e.role} tr={tr} />
                    <span className={short ? "truncate" : "line-clamp-2"}>{e.title}</span>
                    {short && <span className="ml-1 shrink-0 font-normal text-muted">{tr.fmt(e.start, "HH:mm")}</span>}
                  </p>
                  {!short && (
                    <p className="flex flex-wrap items-center gap-x-2 text-muted">
                      <span className="tabular-nums">
                        {tr.fmt(e.start, "HH:mm")}–{tr.fmt(e.end, "HH:mm")}
                      </span>
                      {e.room && (
                        <span className="inline-flex items-center gap-0.5">
                          <DoorOpen className="size-3" /> {e.room.name}
                        </span>
                      )}
                      {e.location && e.location !== e.room?.name && (
                        <span className="inline-flex min-w-0 items-center gap-0.5">
                          <MapPin className="size-3 shrink-0" /> <span className="truncate">{e.location}</span>
                        </span>
                      )}
                      {e.meetingUrl && <Video className="size-3" aria-label={tr("online")} />}
                    </p>
                  )}
                </>
              );
              const cls = cn("absolute overflow-hidden rounded-md bg-surface text-xs shadow-sm hover:z-10 hover:shadow-md", e.hidden && "opacity-50");
              const body = <div className={cn("h-full overflow-hidden rounded-md px-1.5 py-0.5", e.birthday ? "bg-warning-soft" : chipClass(e.category))}>{inner}</div>;
              const style = { top: top + 1, height: height - 2, left: `calc(${(col / cols) * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)` };
              return linkEvents ? (
                <Link prefetch={false} key={e.key} href={href(e)} className={cls} style={style} title={e.title}>
                  {body}
                </Link>
              ) : (
                <div key={e.key} className={cls} style={style} title={e.title}>
                  {body}
                </div>
              );
            })}
            {isToday(day) && <NowLine hourHeight={HOUR} />}
          </div>
        </div>
      </ScrollToHour>
    </div>
  );
}
