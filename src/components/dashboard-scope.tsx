"use client";

import { useT } from "@/components/i18n-provider";
import { useState, useTransition } from "react";
import { User, Users } from "lucide-react";
import { setDashboardScope } from "@/app/(app)/einstellungen/actions";
import { cn } from "@/components/ui";

const OPTIONS = [
  { value: "ich", label: "Nur ich", hint: "Kacheln und Aufgaben zeigen nur deine Aufgaben", icon: User },
  { value: "alle", label: "Alles", hint: "Kacheln und Aufgaben zeigen alle Aufgaben des Teams", icon: Users },
] as const;

/**
 * Schalter auf der Übersicht (nur Admins): Aufgaben-Kacheln und Aufgaben-Bereich für „Nur ich“ oder „Alles“.
 * Schaltet sofort optisch um und lädt die Zahlen im Hintergrund neu.
 */
export function DashboardScopeSwitch({ current }: { current: "ich" | "alle" }) {
  const tr = useT();
  const [scope, setLocal] = useState(current);
  const [pending, start] = useTransition();

  function choose(v: "ich" | "alle") {
    if (v === scope) return;
    setLocal(v);
    start(() => setDashboardScope(v));
  }

  return (
    <div
      role="radiogroup"
      aria-label={tr("Aufgaben auf der Übersicht")}
      aria-busy={pending || undefined}
      className={cn("inline-flex gap-1 rounded-lg bg-surface-2 p-1 transition-opacity", pending && "opacity-70")}
    >
      {OPTIONS.map(({ value, label, hint, icon: Icon }) => {
        const active = scope === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            title={tr(hint)}
            onClick={() => choose(value)}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition",
              active ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
            )}
          >
            <Icon className="size-3.5 shrink-0" />
            {tr(label)}
          </button>
        );
      })}
    </div>
  );
}
