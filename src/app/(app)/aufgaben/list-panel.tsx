"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { cn } from "@/components/ui";
import { TODO_FILTER_COOKIE, TODO_LIST_COOKIE } from "@/lib/todo-prefs";

/** Cookie mit dem Zustand; die Aufgabenseite liest ihn (gleicher Name dort), damit nichts springt */
const LIST_PANEL_COOKIE = "aufgaben-listen";


/** Merkt sich Liste und Filter, damit sie nach einem Seitenwechsel (z. B. Kontakte → Aufgaben) noch gelten */
export function RememberTodoView({ list, filter }: { list: string; filter: string }) {
  useEffect(() => {
    const opts = `; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    document.cookie = `${TODO_LIST_COOKIE}=${encodeURIComponent(list)}${opts}`;
    document.cookie = `${TODO_FILTER_COOKIE}=${encodeURIComponent(filter)}${opts}`;
  }, [list, filter]);
  return null;
}

const Ctx = createContext<{ collapsed: boolean; toggle: () => void }>({
  collapsed: false,
  toggle: () => {},
});

/**
 * Aufgabenseite: linker Listenbereich, am PC ein- und ausblendbar.
 * Auf dem Handy liegen die Listen ohnehin als Leiste über den Aufgaben und bleiben immer sichtbar.
 */
export function ListPanelLayout({
  initialCollapsed,
  lists,
  children,
}: {
  initialCollapsed: boolean;
  lists: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${LIST_PANEL_COOKIE}=${next ? "zu" : "auf"}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  };
  return (
    <Ctx.Provider value={{ collapsed, toggle }}>
      <div
        className={cn(
          "grid grid-cols-1 gap-6",
          !collapsed && "lg:grid-cols-[240px_minmax(0,1fr)]",
        )}
      >
        <div className={cn("flex flex-col gap-3", collapsed && "lg:hidden")}>{lists}</div>
        {children}
      </div>
    </Ctx.Provider>
  );
}

/** Knopf vor dem Listentitel (nur am PC): Listenbereich ein- oder ausblenden */
export function ListPanelToggle() {
  const tr = useT();
  const { collapsed, toggle } = useContext(Ctx);
  const label = collapsed ? tr("Listen einblenden") : tr("Listen ausblenden");
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={!collapsed}
      aria-label={label}
      title={label}
      className="hidden size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text lg:grid"
    >
      <Icon className="size-4" />
    </button>
  );
}
