"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "@/components/i18n-provider";
import { newerThan } from "@/lib/changelog";

const KEY = "changelog-gesehen";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener("changelog-gesehen", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("changelog-gesehen", cb);
  };
};
const read = () => localStorage.getItem(KEY);

/** Kleiner Punkt „Neu“ im Menü, solange die aktuelle Version noch nicht angesehen wurde. */
export function ChangelogNewDot({ version }: { version: string }) {
  const tr = useT();
  const seen = useSyncExternalStore(subscribe, read, () => version);
  // Erster Besuch überhaupt: nichts anzeigen, nur die aktuelle Version merken
  useEffect(() => {
    if (read() === null) localStorage.setItem(KEY, version);
  }, [version]);
  if (seen === null || seen === version) return null;
  return (
    <span className="ml-auto rounded-full bg-accent px-1.5 py-0.5 text-[10px] leading-none font-semibold text-accent-text">
      {tr("Neu")}
    </span>
  );
}

/** Markiert Versionen, die seit dem letzten Besuch der Changelog-Seite dazugekommen sind. */
export function NewSinceBadge({ version }: { version: string }) {
  const tr = useT();
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- einmalig aus localStorage lesen
    setSeen(read());
  }, []);
  if (!seen || !newerThan(version, seen)) return null;
  return (
    <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-text">
      {tr("Neu seit deinem letzten Besuch")}
    </span>
  );
}

/** Steht unter der Liste: läuft nach den Markierungen und merkt sich die aktuelle Version als gesehen. */
export function MarkChangelogSeen({ current }: { current: string }) {
  useEffect(() => {
    localStorage.setItem(KEY, current);
    window.dispatchEvent(new Event("changelog-gesehen"));
  }, [current]);
  return null;
}
