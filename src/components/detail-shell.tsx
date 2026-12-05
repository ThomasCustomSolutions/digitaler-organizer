"use client";

import { useT } from "@/components/i18n-provider";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Rahmen für Detailansichten (Aufgabe, Termin): ein Klick neben den Inhalt oder
 * die Escape-Taste führt zurück zur Übersicht. Bei ungespeicherten Änderungen
 * wird vorher nachgefragt.
 */
export function DetailShell({
  backHref,
  className,
  children,
}: {
  backHref: string;
  className?: string;
  children: ReactNode;
}) {
  const tr = useT();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const markDirty = (e: Event) => {
      if ((e.target as HTMLElement).closest("form")) dirty.current = true;
    };
    const saved = () => (dirty.current = false);
    // Ein offenes Menü oder ein Dialog wird zuerst selbst geschlossen
    const overlayOpen = () => {
      if (document.querySelector("dialog[open], [role=dialog]")) return true;
      const menus = document.querySelectorAll("details[open]");
      menus.forEach((d) => d.removeAttribute("open"));
      return menus.length > 0;
    };
    const leave = () => {
      if (dirty.current && !window.confirm(tr("Ungespeicherte Änderungen verwerfen?"))) return;
      router.push(backHref);
    };

    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.defaultPrevented) return;
      const t = e.target as Element;
      if (
        el.contains(t) ||
        t.closest("header, nav, aside, dialog, details, a, button, input, select, textarea, label, [role=dialog]")
      )
        return;
      if (window.getSelection()?.toString()) return;
      if (overlayOpen()) return;
      leave();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || overlayOpen()) return;
      leave();
    };

    el.addEventListener("input", markDirty);
    el.addEventListener("change", markDirty);
    el.addEventListener("submit", saved);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("input", markDirty);
      el.removeEventListener("change", markDirty);
      el.removeEventListener("submit", saved);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [backHref, router, tr]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
