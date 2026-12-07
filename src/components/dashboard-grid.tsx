"use client";

import { useT } from "@/components/i18n-provider";
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, GripVertical, LayoutGrid, Maximize, RotateCcw, X } from "lucide-react";
import { useMinuteRefresh } from "@/components/live-clock";
import { Button, cn } from "@/components/ui";
import { SIZES, defaultLayout, type LayoutItem, type Size, type Widget, type WidgetKey } from "@/lib/dashboard";
import { hideDashboardWidget, saveDashboardLayout } from "@/app/(app)/einstellungen/actions";
import { DashboardCustomizer } from "@/components/dashboard-customizer";

/** Breite je Größe: Handy 1 Spalte, Tablet 2, PC 6 (klein = 1/3, mittel = 1/2, groß = ganze Breite). */
const SPAN: Record<Size, string> = {
  s: "lg:col-span-2",
  m: "lg:col-span-3",
  l: "md:col-span-2 lg:col-span-6",
};

type Item = { key: WidgetKey; size: Size; label: string; node: ReactNode };

/**
 * Bereiche der Übersicht. Über „Anordnen“ lassen sie sich mit Maus oder Finger am Griff
 * verschieben, per Tastatur (Griff fokussieren, Pfeiltasten) umsortieren und in der Größe
 * ändern. Alles wird sofort pro Nutzer gespeichert.
 */
export function DashboardGrid({
  items,
  layout,
  heading,
  hidden,
  available,
  reports,
  scope,
}: {
  items: Item[];
  /** Vollständiges gespeichertes Layout, damit ausgeblendete Bereiche ihren Platz behalten */
  layout: LayoutItem[];
  heading: ReactNode;
  /** Ausgeblendete und verfügbare Bereiche (für „Anpassen“) */
  hidden: Widget[];
  available: Widget[];
  /** Gespeicherte eigene Auswertungen, die sich auf die Übersicht holen lassen */
  reports: { id: string; name: string }[];
  /** Admins: „Nur ich / Alles“ für Aufgaben-Kacheln und Aufgaben-Bereich (sonst nicht gesetzt) */
  scope?: "ich" | "alle";
}) {
  const tr = useT();
  const router = useRouter();
  // Namen der Bereiche (feste schon übersetzt, Auswertungen mit ihrem gespeicherten Namen)
  const labels = new Map(items.map((i) => [i.key, i.label]));
  const labelOf = (k: WidgetKey) => labels.get(k) ?? k;
  const [editing, setEditing] = useState(false);
  const [order, setOrder] = useState(() => items.map((i) => i.key));
  const [sizes, setSizes] = useState(() => Object.fromEntries(items.map((i) => [i.key, i.size])) as Record<WidgetKey, Size>);
  const [dragging, setDragging] = useState<WidgetKey | null>(null);
  const [announce, setAnnounce] = useState("");
  const [, startTransition] = useTransition();
  const focusKey = useRef<WidgetKey | null>(null);
  const [over, setOver] = useState<WidgetKey | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const grips = useRef(new Map<WidgetKey, HTMLButtonElement>());
  // Per X ausgeblendet, Server-Antwort steht evtl. noch aus
  const [removed, setRemoved] = useState<WidgetKey[]>([]);
  const pending = useRef(new Set<WidgetKey>());

  // Daten jede Minute neu laden (nur bei sichtbarem Tab, nicht beim Anordnen)
  const refresh = useCallback(() => router.refresh(), [router]);
  useMinuteRefresh(refresh, editing || !!dragging);

  // Neue Daten vom Server (z. B. nach dem Speichern oder Ein-/Ausblenden) übernehmen
  const sig = items.map((i) => `${i.key}:${i.size}`).join(",");
  const [prevSig, setPrevSig] = useState(sig);
  // Neue Serverdaten: nur noch Bereiche lokal verstecken, deren Speichern noch läuft.
  // Sonst blieben z. B. über „Anpassen“ wieder eingeblendete Bereiche unsichtbar.
  const [prevItems, setPrevItems] = useState(items);
  if (items !== prevItems) {
    setPrevItems(items);
    setRemoved((r) => r.filter((k) => pending.current.has(k)));
  }
  if (sig !== prevSig) {
    setPrevSig(sig);
    setOrder(items.map((i) => i.key));
    setSizes(Object.fromEntries(items.map((i) => [i.key, i.size])) as Record<WidgetKey, Size>);
  }

  // Nach dem Verschieben per Tastatur den Fokus auf dem Griff halten
  useEffect(() => {
    if (focusKey.current) grips.current.get(focusKey.current)?.focus();
    focusKey.current = null;
  }, [order]);

  function persist(nextOrder: WidgetKey[], nextSizes: Record<WidgetKey, Size>) {
    // Sichtbare Bereiche in neuer Reihenfolge in die Plätze der sichtbaren einsetzen
    const queue = [...nextOrder];
    const full = layout.map((l) => {
      if (!nextOrder.includes(l.key)) return l;
      const key = queue.shift()!;
      return { key, size: nextSizes[key] };
    });
    startTransition(async () => {
      await saveDashboardLayout(full);
      router.refresh();
    });
  }

  function move(key: WidgetKey, to: number, keyboard = false) {
    const from = order.indexOf(key);
    to = Math.max(0, Math.min(order.length - 1, to));
    if (from === to) return order;
    const next = [...order];
    next.splice(from, 1);
    next.splice(to, 0, key);
    if (keyboard) {
      focusKey.current = key;
      setAnnounce(tr("{v0}: Position {v1} von {length}", { v0: labelOf(key), v1: to + 1, length: next.length }));
      persist(next, sizes);
    }
    setOrder(next);
    return next;
  }

  function resize(key: WidgetKey, size: Size) {
    const next = { ...sizes, [key]: size };
    setSizes(next);
    setAnnounce(`${labelOf(key)}: ${tr(SIZES.find((s) => s.key === size)!.label)}`);
    persist(order, next);
  }

  // Ziehen mit Maus, Finger oder Stift (Pointer-Events, Griff hat touch-action: none)
  function onPointerDown(e: React.PointerEvent<HTMLButtonElement>, key: WidgetKey) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(key);
    setPos({ x: e.clientX, y: e.clientY });
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!dragging) return;
    setPos({ x: e.clientX, y: e.clientY });
    // Am Rand automatisch scrollen (lange Übersicht, Handy)
    if (e.clientY < 70) window.scrollBy(0, -14);
    else if (e.clientY > window.innerHeight - 90) window.scrollBy(0, 14);
    const target = document
      .elementsFromPoint(e.clientX, e.clientY)
      .map((el) => (el as HTMLElement).closest<HTMLElement>("[data-widget]"))
      .find(Boolean)?.dataset.widget as WidgetKey | undefined;
    // Über einer Lücke zwischen zwei Bereichen das letzte Ziel behalten
    if (target) setOver(target === dragging ? null : target);
  }
  function onPointerUp() {
    if (!dragging) return;
    const next = over ? move(dragging, order.indexOf(over)) : order;
    setAnnounce(tr("{v0}: Position {v1} von {length}", { v0: labelOf(dragging), v1: next.indexOf(dragging) + 1, length: next.length }));
    setDragging(null);
    setOver(null);
    if (over) persist(next, sizes);
  }

  // Reihenfolge und Größen auf Standard; ausgeblendete Bereiche bleiben aus, eigene Auswertungen hinten
  function reset() {
    if (!window.confirm(tr("Anordnung und Größen der Übersicht auf Standard zurücksetzen?"))) return;
    const full = defaultLayout(layout);
    const visible = new Set(order);
    setOrder(full.map((l) => l.key).filter((k) => visible.has(k)));
    setSizes(Object.fromEntries(full.map((l) => [l.key, l.size])) as Record<WidgetKey, Size>);
    setAnnounce(tr("Übersicht auf Standard zurückgesetzt"));
    startTransition(async () => {
      await saveDashboardLayout(full);
      router.refresh();
    });
  }

  async function bigScreen() {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
    } catch {
      // Vollbild nicht erlaubt (z. B. iPhone): Ansicht trotzdem öffnen
    }
    router.push("/big-screen");
  }

  function remove(key: WidgetKey) {
    setRemoved((r) => [...r, key]);
    pending.current.add(key);
    setAnnounce(tr("{v0} ausgeblendet. Über „Anpassen“ holst du ihn zurück.", { v0: labelOf(key) }));
    startTransition(async () => {
      try {
        await hideDashboardWidget(key);
      } catch {
        // Speichern fehlgeschlagen: Bereich wieder zeigen
        setRemoved((r) => r.filter((k) => k !== key));
      } finally {
        pending.current.delete(key);
      }
      router.refresh();
    });
  }

  const byKey = new Map(items.filter((i) => !removed.includes(i.key)).map((i) => [i.key, i]));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        {heading}
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={bigScreen} title={tr("Übersicht im Vollbild, z. B. für einen großen Bildschirm")}>
            <Maximize className="size-4" /> {tr("Big Screen")}</Button>
          {editing && (
            <Button type="button" variant="secondary" size="sm" onClick={reset} title={tr("Reihenfolge und Größen auf Standard zurücksetzen")}>
              <RotateCcw className="size-4" /> {tr("Zurücksetzen")}
            </Button>
          )}
          <Button
            type="button"
            variant={editing ? "primary" : "ghost"}
            size="sm"
            onClick={() => setEditing((v) => !v)}
            aria-pressed={editing}
          >
            {editing ? <Check className="size-4" /> : <LayoutGrid className="size-4" />} {editing ? tr("Fertig") : tr("Anordnen")}
          </Button>
          {/* Per X ausgeblendete Bereiche gelten sofort als ausgeblendet, auch bevor der Server geantwortet hat */}
          <DashboardCustomizer
            hidden={[...new Set([...hidden, ...removed])] as Widget[]}
            available={available}
            reports={reports}
            scope={scope}
            shownReports={order.filter((k) => k.startsWith("bericht:") && !removed.includes(k)).map((k) => k.slice("bericht:".length))}
          />
        </div>
      </div>

      {editing && (
        <p className="mb-4 rounded-lg border border-border bg-surface-2 px-4 py-2.5 text-sm text-muted">
          {tr("Bereiche am Griff")}{" "}<GripVertical className="inline size-4 align-text-bottom" /> {tr("ziehen oder den Griff mit Tab ansteuern und mit den Pfeiltasten verschieben. Die Größe wählst du oben rechts im Bereich.")}</p>
      )}
      {dragging && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-[140%] rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-accent-text shadow-lg"
          style={{ left: pos.x, top: pos.y }}
        >
          {labelOf(dragging)}
          {over && ` ${order.indexOf(over) < order.indexOf(dragging) ? tr("vor") : tr("hinter")} „${labelOf(over)}“`}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <div
        className={cn("grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-6", dragging && "cursor-grabbing select-none")}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {order.map((key, i) => {
          const item = byKey.get(key);
          if (!item) return null;
          const size = sizes[key] ?? item.size;
          return (
            <section
              key={key}
              data-widget={key}
              aria-label={labelOf(key)}
              className={cn(
                "@container relative flex min-w-0 flex-col",
                SPAN[size],
                editing && "rounded-xl ring-2 ring-accent/40 ring-offset-4 ring-offset-bg",
                dragging === key && "opacity-50",
                over === key && "ring-4 ring-accent",
              )}
            >
              {editing && (
                <div className="mb-2 flex items-center gap-2">
                  <button
                    type="button"
                    ref={(el) => {
                      if (el) grips.current.set(key, el);
                      else grips.current.delete(key);
                    }}
                    className="grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg border border-border bg-surface text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-accent active:cursor-grabbing"
                    aria-label={tr("{v0} verschieben, Position {v1} von {length}. Pfeiltasten zum Verschieben.", { v0: labelOf(key), v1: i + 1, length: order.length })}
                    onPointerDown={(e) => onPointerDown(e, key)}
                    onKeyDown={(e) => {
                      const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
                      if (step) move(key, i + step, true);
                      else if (e.key === "Home") move(key, 0, true);
                      else if (e.key === "End") move(key, order.length - 1, true);
                      else return;
                      e.preventDefault();
                    }}
                  >
                    <GripVertical className="size-5" />
                  </button>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{labelOf(key)}</span>
                  <div role="radiogroup" aria-label={tr("Größe von {v0}", { v0: labelOf(key) })} className="flex shrink-0 rounded-lg border border-border bg-surface p-0.5">
                    {SIZES.map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        role="radio"
                        aria-checked={size === s.key}
                        title={tr(s.label)}
                        onClick={() => resize(key, s.key)}
                        className={cn(
                          "h-7 min-w-8 rounded-md px-2 text-xs font-semibold",
                          size === s.key ? "bg-accent text-accent-text" : "text-muted hover:text-text",
                        )}
                      >
                        {tr(s.label)[0]}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(key)}
                    title={tr("Ausblenden (zurück über „Anpassen“)")}
                    aria-label={tr("{v0} ausblenden", { v0: labelOf(key) })}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-danger text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-danger"
                  >
                    <X className="size-4" strokeWidth={2.5} />
                  </button>
                </div>
              )}
              <div className={cn("flex-1", editing && "pointer-events-none opacity-70 select-none")} inert={editing}>
                {item.node}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
