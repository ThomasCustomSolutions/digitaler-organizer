"use client";

import { useT } from "@/components/i18n-provider";

/** „Alle“ / „Keine“ für die Checkboxen eines Abschnitts der Vorschau. */
export function SectionToggle({ section }: { section: string }) {
  const tr = useT();
  const set = (on: boolean) =>
    document
      .querySelectorAll<HTMLInputElement>(`[data-section="${section}"] input[type=checkbox][name=del]`)
      .forEach((el) => (el.checked = on));
  return (
    <span className="flex gap-2 text-xs">
      <button type="button" className="text-accent hover:underline" onClick={() => set(true)}>
        {tr("Alle")}
      </button>
      <button type="button" className="text-accent hover:underline" onClick={() => set(false)}>
        {tr("Keine")}
      </button>
    </span>
  );
}
