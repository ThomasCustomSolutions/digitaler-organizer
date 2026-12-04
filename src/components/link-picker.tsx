"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui";

export type LinkOption = { id: string; label: string; sub?: string | null };

/**
 * Mehrfachauswahl mit Suchfeld, z. B. Kontakte oder Dokumente an einem Termin.
 * Die gewählten ids gehen als versteckte Felder mit dem Namen `name` ins Formular.
 */
export function LinkPicker({
  name,
  options,
  selected: initial,
  hrefBase,
  placeholder,
  readOnly = false,
  empty = "Nichts verknüpft",
}: {
  name: string;
  options: LinkOption[];
  selected: LinkOption[];
  hrefBase: string;
  placeholder: string;
  readOnly?: boolean;
  empty?: string;
}) {
  const [selected, setSelected] = useState(initial);
  const [query, setQuery] = useState("");
  const listId = useId();
  const chosen = new Set(selected.map((s) => s.id));
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = terms.length
    ? options
        .filter((o) => !chosen.has(o.id))
        .filter((o) => terms.every((t) => `${o.label} ${o.sub ?? ""}`.toLowerCase().includes(t)))
        .slice(0, 8)
    : [];

  function add(o: LinkOption) {
    setSelected((s) => [...s, o]);
    setQuery("");
  }

  return (
    <div className="flex flex-col gap-2">
      {selected.map((s) => (
        <input key={s.id} type="hidden" name={name} value={s.id} />
      ))}
      {selected.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {selected.map((s) => (
            <li
              key={s.id}
              className="flex items-center gap-1 rounded-full bg-accent-soft py-0.5 pr-1 pl-2.5 text-sm text-accent"
            >
              <Link
                href={`${hrefBase}/${s.id}`}
                className="max-w-56 truncate hover:underline"
                title={s.sub ?? undefined}
              >
                {s.label}
              </Link>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setSelected((list) => list.filter((x) => x.id !== s.id))}
                  aria-label={`${s.label} entfernen`}
                  className="grid size-5 place-items-center rounded-full hover:bg-accent hover:text-accent-text"
                >
                  <X className="size-3" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        readOnly && <p className="text-sm text-muted">{empty}</p>
      )}
      {!readOnly && (
        <div className="relative">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (matches[0]) add(matches[0]);
              }
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            aria-controls={listId}
            autoComplete="off"
          />
          {query && (
            <ul
              id={listId}
              className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-surface shadow-lg"
            >
              {matches.length === 0 ? (
                <li className="px-3 py-2 text-sm text-muted">Kein Treffer</li>
              ) : (
                matches.map((o) => (
                  <li key={o.id}>
                    <button
                      type="button"
                      onClick={() => add(o)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2"
                    >
                      <Plus className="size-3.5 shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate">
                        {o.label}
                        {o.sub && <span className="text-muted"> · {o.sub}</span>}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
