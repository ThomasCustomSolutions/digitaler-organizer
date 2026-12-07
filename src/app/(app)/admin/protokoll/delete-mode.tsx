"use client";

import { useT } from "@/components/i18n-provider";
import { useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui";

/**
 * Löschmodus fürs Aktivitätsprotokoll: Haken und Löschknöpfe erscheinen erst nach Klick auf „Löschmodus“.
 * Ausgeblendet wird per CSS (globals.css: [data-loeschmodus="aus"] .nur-loeschmodus), damit die
 * Einträge selbst Server-Komponenten bleiben.
 */
export function DeleteMode({ tools, initial, children }: { tools: ReactNode; initial: boolean; children: ReactNode }) {
  const tr = useT();
  const [on, setOn] = useState(initial);
  return (
    <div data-loeschmodus={on ? "an" : "aus"}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant={on ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={on}
          onClick={() => {
            if (on) document.querySelectorAll<HTMLInputElement>('input[form="log-auswahl"][name=id]').forEach((el) => (el.checked = false));
            setOn(!on);
          }}
        >
          <Trash2 className="size-4" /> {on ? tr("Löschmodus beenden") : tr("Löschmodus")}
        </Button>
        {on && tools}
      </div>
      {children}
    </div>
  );
}
