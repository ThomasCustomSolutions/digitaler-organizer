"use client";

import { useT } from "@/components/i18n-provider";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Globe, Search } from "lucide-react";
import { Input, cn } from "@/components/ui";
import { SEARCH_AREAS, areaOf, type SearchArea } from "@/lib/search-areas";

const IN_PAGE: Partial<Record<SearchArea, string[]>> = {
  kontakte: ["ansicht"],
  dokumente: ["ordner", "tag", "vorlagen"],
};

/**
 * Suche oben in der Kopfzeile, auf jeder Seite an derselben Stelle.
 * Standard: nur der aktuelle Bereich. Mit dem Schalter „Global“ wird überall gesucht,
 * Treffer aus dem aktuellen Bereich stehen dann oben.
 */
export function HeaderSearch() {
  const tr = useT();
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const onSearchPage = pathname === "/suche";
  const area = onSearchPage ? ((params.get("bereich") as SearchArea | null) ?? null) : areaOf(pathname);
  const validArea = area && area in SEARCH_AREAS ? area : null;
  const [global, setGlobal] = useState(onSearchPage ? params.has("global") || !validArea : false);
  const isGlobal = global || !validArea;
  const current = onSearchPage || (validArea && IN_PAGE[validArea]) ? (params.get("q") ?? "") : "";

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    const s = new URLSearchParams();
    if (!isGlobal && validArea && IN_PAGE[validArea] && !onSearchPage) {
      // Direkt auf der Bereichsseite filtern, Ansicht/Ordner bleiben erhalten
      for (const k of IN_PAGE[validArea]!) if (params.has(k)) s.set(k, params.get(k)!);
      if (q) s.set("q", q);
      const qs = s.toString();
      router.push(`/${validArea}${qs ? `?${qs}` : ""}`);
      return;
    }
    if (q) s.set("q", q);
    if (validArea) s.set("bereich", validArea);
    if (isGlobal) s.set("global", "1");
    router.push(`/suche?${s}`);
  }

  const placeholder = isGlobal ? tr("Überall suchen …") : tr("In {v0} suchen …", { v0: tr.locale === "de" ? tr(SEARCH_AREAS[validArea!]) : tr(SEARCH_AREAS[validArea!]).toLowerCase() });

  return (
    <form onSubmit={submit} role="search" className="relative min-w-0 flex-1 md:max-w-md">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
      <Input
        key={`${pathname}?${current}`}
        name="q"
        type="search"
        defaultValue={current}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn("h-9 pl-9", validArea ? "pr-10 sm:pr-24" : "pr-3")}
      />
      {validArea && (
        <button
          type="button"
          role="switch"
          aria-checked={isGlobal}
          aria-label={tr("Global")}
          onClick={() => setGlobal(!global)}
          title={isGlobal ? tr("Global: alle Bereiche, aktueller Bereich zuerst") : tr("Nur im aktuellen Bereich suchen")}
          className={cn(
            "absolute top-1/2 right-1.5 flex h-6 -translate-y-1/2 items-center gap-1 rounded-md px-2 text-xs font-medium transition",
            isGlobal ? "bg-accent text-accent-text" : "bg-surface-2 text-muted hover:text-text",
          )}
        >
          <Globe className="size-3.5" />
          <span className="hidden sm:inline">{tr("Global")}</span>
        </button>
      )}
    </form>
  );
}
