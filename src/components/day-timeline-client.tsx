"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Scrollt die Tagesansicht beim Öffnen zur ersten interessanten Stunde (z. B. 7 Uhr). */
export function ScrollToHour({ hour, hourHeight, className, children }: { hour: number; hourHeight: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = hour * hourHeight;
  }, [hour, hourHeight]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/** Rote Linie für die aktuelle Uhrzeit, rückt jede Minute weiter. */
export function NowLine({ hourHeight }: { hourHeight: number }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  if (!now) return null;
  const top = (now.getHours() + now.getMinutes() / 60) * hourHeight;
  return (
    <div className="pointer-events-none absolute inset-x-0 z-20" style={{ top }} aria-hidden>
      <div className="relative h-0.5 bg-danger">
        <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-danger" />
      </div>
    </div>
  );
}
