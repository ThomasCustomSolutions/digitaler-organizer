"use client";

import { useT } from "@/components/i18n-provider";

/** Markiert oder entfernt alle Haken der Protokolleinträge auf dieser Seite. */
export function SelectToggle() {
  const tr = useT();
  const set = (on: boolean) =>
    document.querySelectorAll<HTMLInputElement>('input[form="log-auswahl"][name=id]').forEach((el) => (el.checked = on));
  return (
    <span className="flex gap-3 text-sm">
      <button type="button" className="text-accent hover:underline" onClick={() => set(true)}>
        {tr("Alle auf dieser Seite markieren")}
      </button>
      <button type="button" className="text-accent hover:underline" onClick={() => set(false)}>
        {tr("Keine")}
      </button>
    </span>
  );
}
