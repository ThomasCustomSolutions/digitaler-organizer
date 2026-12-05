"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Maximize, Minimize, RefreshCw, X } from "lucide-react";
import { buttonClass, cn } from "@/components/ui";
import { greeting, type Size, type Widget } from "@/lib/dashboard";

type Item = { key: Widget; size: Size; node: ReactNode };

const REFRESH_MS = 60_000;

/**
 * Vollbild-Übersicht für große Bildschirme. Oben „Dein Tag“, Kennzahlen und Uhr, darunter
 * alle übrigen Bereiche in zwei Zeilen, die den ganzen Bildschirm füllen („Groß“ = volle Höhe).
 * Daten werden jede Minute neu geladen, die Schrift wächst mit der Bildschirmbreite.
 */
export function BigScreen({ name, serverNow, top, rest }: { name: string; serverNow: number; top: Item[]; rest: Item[] }) {
  const tr = useT();
  const router = useRouter();
  const [now, setNow] = useState(serverNow);
  const [full, setFull] = useState(false);
  const [updated, setUpdated] = useState(serverNow);

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 5_000);
    const refresh = setInterval(() => {
      router.refresh();
      setUpdated(Date.now());
    }, REFRESH_MS);
    const onFs = () => setFull(!!document.fullscreenElement);
    const first = setTimeout(() => {
      setNow(Date.now());
      onFs();
    }, 0);
    document.addEventListener("fullscreenchange", onFs);
    // Bildschirm nicht abschalten lassen, solange die Ansicht offen ist
    let lock: { release: () => Promise<void> } | null = null;
    const wake = async () => {
      try {
        lock = await (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<typeof lock> } }).wakeLock?.request("screen") ?? null;
      } catch {
        lock = null;
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
        void wake();
      }
    };
    void wake();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(clock);
      clearInterval(refresh);
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [router]);

  function toggleFull() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }

  // Zwei Zeilen: „Groß“ belegt eine ganze Spalte, sonst eine halbe. Bei ungerader Zahl wird der
  // letzte kleinere Bereich hoch, damit keine Lücke bleibt.
  const cells = rest.reduce((n, w) => n + (w.size === "l" ? 2 : 1), 0);
  const lastHalf = rest.findLastIndex((w) => w.size !== "l");
  const cols = Math.max(1, Math.ceil(cells / 2));
  const tall = (w: Item, i: number) => w.size === "l" || (cells % 2 === 1 && i === lastHalf);
  const d = new Date(now);
  const tag = top.find((w) => w.key === "tag");
  const zahlen = top.find((w) => w.key === "zahlen");

  return (
    <div className="flex min-h-dvh flex-col gap-4 bg-bg p-4 lg:h-dvh lg:overflow-hidden">
      {/* Schrift und Abstände wachsen mit dem Bildschirm (alles in rem) */}
      <style>{`@media (min-width: 1024px) { html { font-size: clamp(16px, calc(0.5vw + 8px), 34px); } }`}</style>

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted" suppressHydrationWarning>{tr.fmt(d, "EEEE, d. MMMM yyyy")}</p>
          <h1 className="text-2xl font-semibold tracking-tight" suppressHydrationWarning>
            {greeting(d, tr)}, {name}
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <p suppressHydrationWarning className="text-5xl font-semibold tabular-nums" aria-label={tr("Uhrzeit {v0}", { v0: tr.fmt(d, "HH:mm") })}>
            {tr.fmt(d, "HH:mm")}
          </p>
          <div className="flex items-center gap-1 opacity-60 transition hover:opacity-100 focus-within:opacity-100">
            <span className="hidden items-center gap-1 text-xs text-muted xl:flex" title={tr("Aktualisiert sich jede Minute")}>
              <RefreshCw className="size-3" /> <span suppressHydrationWarning>{tr.fmt(new Date(updated), "HH:mm")}</span>
            </span>
            <button type="button" onClick={toggleFull} className={buttonClass("ghost", "sm")} aria-label={full ? tr("Vollbild beenden") : tr("Vollbild")}>
              {full ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
            </button>
            <Link
              href="/"
              onClick={() => document.fullscreenElement && void document.exitFullscreen()}
              className={buttonClass("ghost", "sm")}
              aria-label={tr("Big Screen schließen")}
            >
              <X className="size-4" />
            </Link>
          </div>
        </div>
      </header>

      {(tag || zahlen) && (
        <div className="flex flex-col gap-4 lg:flex-row">
          {tag && <div className="@container min-w-0 lg:flex-[3]">{tag.node}</div>}
          {zahlen && <div className="@container min-w-0 lg:flex-[2]">{zahlen.node}</div>}
        </div>
      )}

      {rest.length > 0 && (
        <div
          className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-2 lg:grid-flow-col-dense lg:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))] lg:grid-rows-2"
          style={{ "--cols": cols } as CSSProperties}
        >
          {rest.map((w, i) => (
            <div key={w.key} className={cn("@container min-h-0 min-w-0 overflow-hidden", tall(w, i) && "lg:row-span-2")}>
              {w.node}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
