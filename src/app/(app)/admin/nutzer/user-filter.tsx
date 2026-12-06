"use client";

import { useT } from "@/components/i18n-provider";
import { useState, type ReactNode } from "react";
import { Search, Users, X } from "lucide-react";
import { Card, EmptyState, Input, Select, cn } from "@/components/ui";
import { USER_FILTERS, type UserFilterKey } from "@/lib/user-filters";

/** Diese Chips erscheinen nur, wenn es passende Konten gibt */
const OPTIONAL: UserFilterKey[] = ["gesperrt", "rechte", "passwort", "pruefen", "inaktiv"];
const HINTS: Partial<Record<UserFilterKey, string>> = {
  rechte: "Einzelrechte statt der Standardrechte der Rolle",
  passwort: "Passwort angefragt oder Einmal-Passwort noch nicht ersetzt",
  inaktiv: "Seit über 30 Tagen nicht angemeldet oder noch nie",
};
const SORTS = { name: "Name", neu: "Neueste zuerst", aktiv: "Zuletzt aktiv" } as const;
type SortKey = keyof typeof SORTS;

export type UserRow = {
  id: string;
  name: string;
  /** Kleingeschriebener Suchtext (Name, Benutzername, E-Mail, Firma, Funktion) */
  text: string;
  tags: UserFilterKey[];
  createdAt: number;
  lastSeen: number;
  /** Fertig gerenderte Zeile vom Server */
  node: ReactNode;
};

const chip = (active: boolean) =>
  cn(
    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm",
    active ? "border-accent bg-accent-soft font-medium text-accent" : "border-border bg-surface text-muted hover:text-text",
  );

/**
 * Nutzerliste mit Suche, Schnellfiltern (Rolle, Status) und Sortierung.
 * Gefiltert wird sofort im Browser; der Zustand steht in der Adresse, damit „Zurück“ ihn behält.
 */
export function UserFilter({
  rows,
  initial,
}: {
  rows: UserRow[];
  initial: { q: string; filter: UserFilterKey; sort: SortKey };
}) {
  const tr = useT();
  const [q, setQ] = useState(initial.q);
  const [filter, setFilter] = useState<UserFilterKey>(initial.filter);
  const [sort, setSort] = useState<SortKey>(initial.sort);

  function update(next: { q?: string; filter?: UserFilterKey; sort?: SortKey }) {
    const s = { q, filter, sort, ...next };
    if (next.q !== undefined) setQ(next.q);
    if (next.filter) setFilter(next.filter);
    if (next.sort) setSort(next.sort);
    const p = new URLSearchParams();
    if (s.q.trim()) p.set("q", s.q.trim());
    if (s.filter !== "alle") p.set("filter", s.filter);
    if (s.sort !== "name") p.set("sortierung", s.sort);
    const qs = p.toString();
    window.history.replaceState(null, "", `/admin/nutzer${qs ? `?${qs}` : ""}`);
  }

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const bySearch = rows.filter((r) => words.every((w) => r.text.includes(w)));
  const count = (f: UserFilterKey) => (f === "alle" ? bySearch.length : bySearch.filter((r) => r.tags.includes(f)).length);
  const shown = bySearch
    .filter((r) => filter === "alle" || r.tags.includes(filter))
    .sort((a, b) =>
      sort === "neu"
        ? b.createdAt - a.createdAt
        : sort === "aktiv"
          ? b.lastSeen - a.lastSeen
          : a.name.localeCompare(b.name, "de"),
    );
  const keys = (Object.keys(USER_FILTERS) as UserFilterKey[]).filter(
    (f) => !OPTIONAL.includes(f) || f === filter || rows.some((r) => r.tags.includes(f)),
  );

  return (
    <>
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="relative block">
          <span className="sr-only">{tr("Nutzer suchen")}</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            type="search"
            value={q}
            onChange={(e) => update({ q: e.target.value })}
            placeholder={tr("Name, Benutzername, E-Mail, Firma …")}
            className="pl-9"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted">
          {tr("Sortieren")}
          <Select value={sort} onChange={(e) => update({ sort: e.target.value as SortKey })} className="w-auto">
            {(Object.keys(SORTS) as SortKey[]).map((s) => (
              <option key={s} value={s}>
                {tr(SORTS[s])}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <nav aria-label={tr("Schnellfilter")} className="relative -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
        {keys.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => update({ filter: f })}
            aria-pressed={f === filter}
            title={HINTS[f] ? tr(HINTS[f]) : undefined}
            className={chip(f === filter)}
          >
            {tr(USER_FILTERS[f])}
            <span className="text-xs opacity-75">{count(f)}</span>
          </button>
        ))}
        {(filter !== "alle" || q) && (
          <button type="button" onClick={() => update({ q: "", filter: "alle" })} className={cn(chip(false), "border-dashed")}>
            <X className="size-3.5" /> {tr("Zurücksetzen")}
          </button>
        )}
      </nav>
      <Card>
        {shown.length === 0 ? (
          <EmptyState icon={<Users className="size-8" />} title={tr("Keine Nutzer gefunden")} text={tr("Ändere die Suche oder den Filter.")} />
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((r) => (
              <li key={r.id}>{r.node}</li>
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-2 text-xs text-muted">{tr("{shown} von {total} Nutzern", { shown: shown.length, total: rows.length })}</p>
    </>
  );
}
