"use client";

import { useT } from "@/components/i18n-provider";
import { useEffect, useState } from "react";
import { cn } from "@/components/ui";

/**
 * Datum und Uhrzeit in einer Zeile und einheitlichem Stil, z. B. „Samstag, 6. Dezember 2026 · 12:34“.
 * Läuft im Browser weiter (Prüfung alle 10 Sekunden, nur wenn der Tab sichtbar ist).
 */
export function LiveClock({ serverNow, className }: { serverNow: number; className?: string }) {
  const tr = useT();
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 10_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const d = new Date(now);
  return (
    <p className={cn("tabular-nums", className)} suppressHydrationWarning>
      <time dateTime={d.toISOString()} suppressHydrationWarning>
        {tr.fmt(d, "EEEE, d. MMMM yyyy")}
        <span aria-hidden> · </span>
        {tr.fmt(d, "HH:mm")}
      </time>
    </p>
  );
}

/**
 * Lädt die Daten der Seite jede Minute neu (router.refresh), aber nur, solange der Tab
 * sichtbar ist und `paused` nicht gesetzt ist (z. B. beim Anordnen). Kommt man nach
 * längerer Zeit zurück, wird sofort aktualisiert. Ein Timer, keine Animation: schont das Handy.
 */
export function useMinuteRefresh(refresh: () => void, paused = false, everyMs = 60_000) {
  useEffect(() => {
    if (paused) return;
    let last = Date.now();
    const run = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - last < everyMs - 1000) return;
      last = Date.now();
      refresh();
    };
    const t = setInterval(run, 5_000);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", run);
    };
  }, [refresh, paused, everyMs]);
}
