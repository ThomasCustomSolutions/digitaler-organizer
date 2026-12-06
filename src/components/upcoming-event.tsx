"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/components/ui";
import { dotClass } from "@/lib/categories";

const SOON = 15 * 60_000;

/** Aktuelle Uhrzeit, die sich alle 15 Sekunden erneuert (startet mit der Serverzeit, damit nichts flackert). */
function useNow(serverNow: number) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  return now;
}

export type UpcomingEventData = {
  key: string;
  id: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  location: string | null;
  category: string | null;
};

/**
 * Ein Termin in „Nächste Termine“. Läuft er gerade, steht dort „Jetzt“; beginnt er in
 * weniger als 15 Minuten, ist die Zeit rot. Vorbei-Termine verschwinden von selbst.
 */
export function UpcomingEvent({ e, serverNow, detailed }: { e: UpcomingEventData; serverNow: number; detailed?: boolean }) {
  const tr = useT();
  const now = useNow(serverNow);
  if (e.end <= now) return null;
  const start = new Date(e.start);
  const running = !e.allDay && e.start <= now;
  const soon = !e.allDay && !running && e.start - now < SOON;
  const today = tr.relativeDay(start) === "Heute";
  const time = e.allDay
    ? tr("{v0}, ganztags", { v0: tr.relativeDay(start) })
    : tr("{v0}, {v1}{v2} Uhr", { v0: tr.relativeDay(start), v1: tr.fmt(start, "HH:mm"), v2: detailed ? `–${tr.fmt(new Date(e.end), "HH:mm")}` : "" });

  return (
    <li>
      <Link prefetch={false}
        href={`/kalender/${e.id}?zurueck=uebersicht`}
        className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2"
      >
        <div className="w-14 shrink-0 text-center">
          <p className="text-[11px] text-muted uppercase" suppressHydrationWarning>{tr.fmt(start, "EEE")}</p>
          <p className="text-lg leading-none font-semibold" suppressHydrationWarning>{tr.fmt(start, "d")}</p>
        </div>
        <span className={cn("h-8 w-1 shrink-0 rounded-full", dotClass(e.category))} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{e.title}</p>
          <p suppressHydrationWarning className={cn("truncate text-xs", running || soon ? "font-medium text-danger" : "text-muted")}>
            {running ? tr("Jetzt, bis {v0} Uhr", { v0: tr.fmt(new Date(e.end), "HH:mm") }) : time}
            {e.location && <span className="text-muted">{` · ${e.location}`}</span>}
          </p>
        </div>
        {running ? (
          <span className="shrink-0 rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-white">{tr("Jetzt")}</span>
        ) : (
          !e.allDay &&
          today && (
            <span suppressHydrationWarning className={cn("shrink-0 text-xs", soon ? "font-semibold text-danger" : "text-accent")}>
              {tr.fromNow(start, new Date(now))}
            </span>
          )
        )}
      </Link>
    </li>
  );
}
