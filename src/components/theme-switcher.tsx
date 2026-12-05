"use client";

import { useT } from "@/components/i18n-provider";
import { useState, useTransition } from "react";
import { Gauge, Laptop, Moon, Sparkles, Sun } from "lucide-react";
import { setTheme } from "@/app/theme-actions";
import { themes, type Theme } from "@/lib/theme";
import { cn } from "@/components/ui";

const icons = { system: Laptop, hell: Sun, dunkel: Moon, cockpit: Gauge, augenkrebs: Sparkles } as const;

export function ThemeSwitcher({ current, compact = false }: { current: Theme; compact?: boolean }) {
  const tr = useT();
  const [theme, setLocal] = useState<Theme>(current);
  const [, start] = useTransition();

  function choose(t: Theme) {
    setLocal(t);
    // sofort umschalten, ohne auf den Server zu warten
    const root = document.documentElement;
    const apply = () => {
      if (t === "system") root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", t);
    };
    // Sanfter Übergang: View Transitions API, sonst kurze CSS-Überblendung.
    // Bei „Bewegung reduzieren“ wird sofort umgeschaltet.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) apply();
    else if (document.startViewTransition) document.startViewTransition(apply);
    else {
      root.classList.add("theme-fade");
      apply();
      setTimeout(() => root.classList.remove("theme-fade"), 450);
    }
    start(() => setTheme(t));
  }

  return (
    <div
      role="radiogroup"
      aria-label={tr("Farbschema")}
      className={cn("grid gap-1 rounded-lg bg-surface-2 p-1", compact ? "grid-cols-5" : "grid-cols-2 sm:grid-cols-5")}
    >
      {themes.map(({ value, label }) => {
        const Icon = icons[value];
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            title={tr(label)}
            onClick={() => choose(value)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition",
              active ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
            )}
          >
            <Icon className="size-4 shrink-0" />
            {!compact && <span className="truncate">{value === "augenkrebs" ? tr("Augenkrebs") : tr(label)}</span>}
          </button>
        );
      })}
    </div>
  );
}
