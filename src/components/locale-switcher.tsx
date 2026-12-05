"use client";

import { useTransition } from "react";
import { setLocale } from "@/app/theme-actions";
import { LOCALES } from "@/lib/i18n";
import { useT } from "@/components/i18n-provider";
import { cn } from "@/components/ui";

/** Umschalter Deutsch/Englisch oben rechts. Gilt für die ganze Oberfläche und wird im Konto gespeichert. */
export function LocaleSwitcher() {
  const tr = useT();
  const [pending, start] = useTransition();
  return (
    <div
      role="radiogroup"
      aria-label={tr("Sprache")}
      className={cn("flex shrink-0 rounded-lg bg-surface-2 p-0.5 text-xs font-semibold", pending && "opacity-60")}
    >
      {LOCALES.map((l) => {
        const active = tr.locale === l.value;
        return (
          <button
            key={l.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={l.label}
            lang={l.value}
            disabled={pending}
            onClick={() => !active && start(() => setLocale(l.value))}
            className={cn(
              "rounded-md px-2 py-1 transition",
              active ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
            )}
          >
            {l.short}
          </button>
        );
      })}
    </div>
  );
}
