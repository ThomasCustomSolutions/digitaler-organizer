"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";
import { FolderTree, Mail, Phone, Plus, X } from "lucide-react";
import { DocumentBrowser } from "@/components/document-browser";
import { Input } from "@/components/ui";

export type LinkOption = {
  id: string;
  label: string;
  sub?: string | null;
  search?: string;
  /** Dokumente: Ordnerpfad ("" = oberste Ebene, null = Vorlage) für die Ordner-Ansicht */
  path?: string | null;
  /** Dokumente: Besitzer (eigene vs. geteilte) */
  group?: string;
  groupName?: string;
  /** Kontakte: für die Knöpfe Mail und Anrufen */
  email?: string | null;
  phone?: string | null;
};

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
  CreateDialog,
  createLabel = "Neu anlegen",
  createHint,
  browse = false,
}: {
  name: string;
  options: LinkOption[];
  selected: LinkOption[];
  hrefBase: string;
  placeholder: string;
  readOnly?: boolean;
  empty?: string;
  /** Optional: Popup zum Neuanlegen (z. B. Kontakt). Bekommt den Suchtext als Vorschlag. */
  CreateDialog?: React.ComponentType<{ query: string; onCreated: (o: LinkOption) => void; onClose: () => void }>;
  createLabel?: string;
  createHint?: string;
  /** Dokumente: zusätzlich „Aus Ordnern wählen“ (Baumansicht) */
  browse?: boolean;
}) {
  const tr = useT();
  const pathname = usePathname();
  const [browsing, setBrowsing] = useState(false);
  const [selected, setSelected] = useState(initial);
  const [extra, setExtra] = useState<LinkOption[]>([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const listId = useId();
  const chosen = new Set(selected.map((s) => s.id));
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = (o: LinkOption) => `${o.label} ${o.sub ?? ""} ${o.search ?? ""}`.toLowerCase();
  // Ohne Suchtext: die ersten Einträge als Vorschlag. Treffer am Wortanfang zuerst.
  const startsWord = (o: LinkOption) => terms.length > 0 && haystack(o).split(/[\s·,]+/).some((w) => w.startsWith(terms[0]));
  const matches = [...extra, ...options]
    .filter((o) => !chosen.has(o.id))
    .filter((o) => terms.every((t) => haystack(o).includes(t)))
    .sort((a, b) => Number(startsWord(b)) - Number(startsWord(a)))
    .slice(0, 8);

  function add(o: LinkOption) {
    setSelected((s) => (s.some((x) => x.id === o.id) ? s : [...s, o]));
    setQuery("");
  }
  function created(o: LinkOption) {
    setExtra((e) => [o, ...e]);
    add(o);
    setCreating(false);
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
                href={`${hrefBase}/${s.id}?zurueck=${encodeURIComponent(pathname)}`}
                className="max-w-56 truncate hover:underline"
                title={s.sub ?? undefined}
              >
                {s.label}
              </Link>
              {s.email && (
                <a href={`mailto:${s.email}`} className="grid size-5 place-items-center rounded-full hover:bg-accent hover:text-accent-text" title={tr("E-Mail an {email}", { email: s.email })} aria-label={tr("E-Mail an {email}", { email: s.email })}>
                  <Mail className="size-3" />
                </a>
              )}
              {s.phone && (
                <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className="grid size-5 place-items-center rounded-full hover:bg-accent hover:text-accent-text" title={tr("Anrufen: {phone}", { phone: s.phone })} aria-label={tr("Anrufen: {phone}", { phone: s.phone })}>
                  <Phone className="size-3" />
                </a>
              )}
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setSelected((list) => list.filter((x) => x.id !== s.id))}
                  aria-label={tr("{name} entfernen", { name: s.label })}
                  className="grid size-5 place-items-center rounded-full hover:bg-accent hover:text-accent-text"
                >
                  <X className="size-3" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        readOnly && <p className="text-sm text-muted">{tr(empty)}</p>
      )}
      {!readOnly && (
        <div className="relative">
          <Input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && open) {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
              }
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
          {open && (matches.length > 0 || query) && (
            <ul
              id={listId}
              className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-surface shadow-lg"
            >
              {matches.length === 0 ? (
                <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-muted">
                  {tr("Kein Treffer")}{/* mousedown abfangen, sonst schließt sich die Liste vor dem Klick */}
                  {CreateDialog && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setCreating(true)}
                      className="font-medium text-accent hover:underline"
                    >
                      {tr(createLabel)}
                    </button>
                  )}
                </li>
              ) : (
                matches.map((o) => (
                  <li key={o.id}>
                    <button
                      type="button"
                      // mousedown: Fokus bleibt im Suchfeld, die Liste schließt sich nicht vorher
                      onMouseDown={(e) => e.preventDefault()}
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
      {!readOnly && (browse || CreateDialog) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
      {!readOnly && browse && (
        <button
          type="button"
          onClick={() => setBrowsing(true)}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-accent hover:underline"
        >
          <FolderTree className="size-4" /> {tr("Aus Ordnern wählen")}
        </button>
      )}
      {!readOnly && CreateDialog && (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-accent hover:underline"
        >
          <Plus className="size-4" /> {tr(createHint ?? createLabel)}
        </button>
      )}
        </div>
      )}
      {browsing && (
        <DocumentBrowser
          options={[...extra, ...options]}
          chosen={chosen}
          onPick={(list) => setSelected((s) => [...s, ...list.filter((o) => !s.some((x) => x.id === o.id))])}
          onClose={() => setBrowsing(false)}
        />
      )}
      {creating && CreateDialog && (
        <CreateDialog query={query} onCreated={created} onClose={() => setCreating(false)} />
      )}
    </div>
  );
}
