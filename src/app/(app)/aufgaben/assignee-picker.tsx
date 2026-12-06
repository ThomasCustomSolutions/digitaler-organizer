"use client";

import { useT } from "@/components/i18n-provider";
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { cn } from "@/components/ui";
import { Avatar } from "@/components/user-menu";

/**
 * Zuständige auswählen (mehrere möglich). Personen, die die Liste noch nicht sehen,
 * sind markiert: Sie bekommen beim Speichern automatisch eine Freigabe.
 * Schickt die Auswahl als mehrere Felder „assigneeIds“.
 */
export function AssigneePicker({
  people,
  members,
  defaultSelected = [],
  disabled,
  canGrant,
}: {
  people: { id: string; name: string }[];
  /** Wer die (gewählte) Liste schon sehen kann */
  members: string[];
  defaultSelected?: string[];
  disabled?: boolean;
  /** Darf der Nutzer die Liste für andere freigeben? Sonst nur Mitglieder wählbar. */
  canGrant: boolean;
}) {
  const tr = useT();
  const [selected, setSelected] = useState<string[]>(defaultSelected);
  const shown = canGrant ? people : people.filter((p) => members.includes(p.id) || selected.includes(p.id));
  const newcomers = selected.filter((id) => !members.includes(id));

  return (
    <div className="flex flex-col gap-1.5">
      {selected.map((id) => (
        <input key={id} type="hidden" name="assigneeIds" value={id} />
      ))}
      <ul className="flex max-h-44 flex-col overflow-y-auto rounded-lg border border-border bg-surface p-1" role="group">
        {shown.length === 0 && <li className="px-2 py-1.5 text-sm text-muted">{tr("Niemand")}</li>}
        {shown.map((p) => {
          const on = selected.includes(p.id);
          const outside = !members.includes(p.id);
          return (
            <li key={p.id}>
              <label
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-2",
                  on && "bg-accent-soft",
                  disabled && "cursor-default",
                )}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={disabled}
                  onChange={(e) =>
                    setSelected((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))
                  }
                  className="size-4 accent-[var(--accent)]"
                />
                <Avatar name={p.name} className="size-5 text-[9px]" />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {outside && (
                  <span className="shrink-0 text-xs text-muted" title={tr("Sieht die Liste noch nicht und bekommt beim Speichern Zugriff")}>
                    <KeyRound className="inline size-3.5" aria-hidden /> {tr("kein Zugriff")}
                  </span>
                )}
              </label>
            </li>
          );
        })}
      </ul>
      {newcomers.length > 0 && (
        <p className="text-xs text-muted">
          {tr("{n} Person(en) ohne Zugriff bekommen beim Speichern eine Freigabe für die Liste (bearbeiten).", { n: newcomers.length })}
        </p>
      )}
    </div>
  );
}
