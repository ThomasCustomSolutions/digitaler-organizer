"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Rahmen für alle Detailansichten (Termin, Aufgabe, Kontakt, Dokument, …): oben ein
 * Knopf „Zurück“, außerdem führen ein Klick neben den Inhalt und die Escape-Taste
 * zurück. Bei ungespeicherten Änderungen wird vorher nachgefragt.
 *
 * Detailseiten nutzen immer die volle Inhaltsbreite wie alle anderen Seiten:
 * bitte kein max-w-… über className setzen (seit 1.38.1).
 */
export function DetailShell({
  backHref,
  backLabel,
  className,
  children,
}: {
  backHref: string;
  /** Beschriftung des Zurück-Knopfs, Standard „Zurück“ */
  backLabel?: string;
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
      <Link
        href={backHref}
        onClick={(e) => {
          if (dirty.current && !window.confirm(tr("Ungespeicherte Änderungen verwerfen?"))) e.preventDefault();
        }}
        className="-ml-2 mb-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-muted hover:bg-surface-2 hover:text-text"
      >
        <ArrowLeft className="size-4" /> {backLabel ?? tr("Zurück")}
      </Link>
      {children}
    </div>
  );
}
