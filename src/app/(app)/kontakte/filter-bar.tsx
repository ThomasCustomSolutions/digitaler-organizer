"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BookmarkPlus, Filter, Pencil, Plus, X } from "lucide-react";
import { Button, ErrorText, Input, Select, cn } from "@/components/ui";
import {
  FILTER_FIELDS,
  FILTER_OPS,
  NO_VALUE_OPS,
  condsOf,
  encodeCond,
  filterQuery,
  type ContactFilter,
  type ContactFilterParams,
  type FilterCond,
  type FilterField,
  type FilterOp,
} from "@/lib/contact-filters";
import { deleteContactFilter, saveContactFilter } from "./actions";

const chip = (active: boolean) =>
  cn(
    "inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-medium",
    active ? "bg-accent text-accent-text" : "bg-surface-2 text-muted hover:text-text",
  );

type Row = { key: number; field: FilterField; op: FilterOp; value: string };
let rowKey = 0;
const toRow = (c: FilterCond): Row => ({ key: ++rowKey, ...c });
const emptyRow = (): Row => ({ key: ++rowKey, field: "city", op: "enthaelt", value: "" });

/**
 * Ansichten (Alle, Favoriten, Team, Kontakte), eigene Schnellfilter als Chips und der
 * Filterbaukasten: beliebiges Feld wählen, Vergleich (enthält, beginnt mit …) und Wert
 * eingeben, mehrere Bedingungen kombinieren und als benannten Schnellfilter speichern.
 */
export function ContactFilterBar({
  params,
  saved,
  suggestions,
}: {
  params: ContactFilterParams;
  saved: ContactFilter[];
  suggestions: Record<string, string[]>;
}) {
  const tr = useT();
  const router = useRouter();
  const active = condsOf(params);
  const [open, setOpen] = useState(active.length > 0);
  const [rows, setRows] = useState<Row[]>(() => (active.length ? active.map(toRow) : [emptyRow()]));
  const [mode, setMode] = useState(params.m === "oder" ? "oder" : "und");
  /** Schnellfilter, der gerade bearbeitet wird (Stift am Chip) */
  const [editing, setEditing] = useState<ContactFilter | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const view = params.ansicht ?? "alle";

  const fieldLabel: Record<FilterField, string> = {
    name: tr("Name (Vor- und Nachname)"),
    firstName: tr("Vorname"),
    lastName: tr("Nachname"),
    company: tr("Firma"),
    position: tr("Funktion / Abteilung"),
    email: tr("E-Mail"),
    phone: tr("Telefon / Mobil"),
    street: tr("Straße"),
    postalCode: tr("PLZ"),
    city: tr("Ort"),
    notes: tr("Notizen"),
  };
  const opLabel: Record<FilterOp, string> = {
    enthaelt: tr("enthält"),
    beginnt: tr("beginnt mit"),
    endet: tr("endet mit"),
    gleich: tr("ist genau"),
    nicht: tr("enthält nicht"),
    leer: tr("ist leer"),
    nichtleer: tr("ist ausgefüllt"),
  };
  const describe = (p: ContactFilterParams) =>
    condsOf(p)
      .map((c) => `${fieldLabel[c.field]} ${opLabel[c.op]}${c.value ? ` „${c.value}“` : ""}`)
      .join(p.m === "oder" ? tr(" oder ") : tr(" und "));

  const go = (p: ContactFilterParams) => {
    const qs = filterQuery(p);
    return `/kontakte${qs ? `?${qs}` : ""}`;
  };
  const same = (a: ContactFilterParams, b: ContactFilterParams) => filterQuery(a) === filterQuery(b);
  const activeSaved = saved.find((f) => same(f.params, params));

  /** Bedingungen aus den Zeilen (leere Werte werden ignoriert) */
  const built = (): ContactFilterParams => {
    const f = rows.filter((r) => NO_VALUE_OPS.includes(r.op) || r.value.trim()).map((r) => encodeCond({ ...r, value: r.value.trim() }));
    return { q: params.q, ansicht: params.ansicht, f, m: mode === "oder" ? "oder" : undefined };
  };
  const apply = () => router.push(go(built()));
  const reset = () => {
    setRows([emptyRow()]);
    setMode("und");
    setEditing(null);
    setNaming(false);
    setError(null);
    router.push(go({ q: params.q, ansicht: params.ansicht }));
  };
  const setRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const startEdit = (f: ContactFilter) => {
    const c = condsOf(f.params);
    setRows(c.length ? c.map(toRow) : [emptyRow()]);
    setMode(f.params.m === "oder" ? "oder" : "und");
    setEditing(f);
    setName(f.name);
    setNaming(true);
    setError(null);
    setOpen(true);
  };
  const suggestName = () => {
    const c = built();
    const first = condsOf(c)[0];
    if (!first || !first.value) return "";
    if (first.field === "city" && (first.op === "gleich" || first.op === "enthaelt")) return tr("Alle aus {ort}", { ort: first.value });
    if (first.field === "firstName" && first.op === "gleich") return tr("Alle {name}s", { name: first.value });
    if (first.field === "phone" && first.op === "beginnt") return tr("Vorwahl {v}", { v: first.value });
    return first.value;
  };
  const save = () =>
    start(async () => {
      const p = built();
      const r = await saveContactFilter(name, p, editing?.id);
      if (r.error) return setError(r.error);
      setError(null);
      setNaming(false);
      setEditing(null);
      setName("");
      router.push(go(p));
      router.refresh();
    });

  const hasConds = built().f!.length > 0;
  const changed = !same(built(), params);

  return (
    <div className="mb-5 flex flex-col gap-3">
      <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {(
          [
            ["alle", tr("Alle")],
            ["favoriten", tr("Favoriten")],
            ["team", tr("Team")],
            ["kontakte", tr("Kontakte")],
          ] as const
        ).map(([key, label]) => (
          <Link key={key} href={go({ ...params, ansicht: key === "alle" ? undefined : key })} className={chip(view === key && !activeSaved)}>
            {label}
          </Link>
        ))}
        {saved.map((f) => {
          const on = activeSaved?.id === f.id;
          return (
            <span key={f.id} className={cn(chip(on), "pr-1")}>
              <Link href={go(f.params)} title={describe(f.params) || tr("Eigener Schnellfilter")}>
                {f.name}
              </Link>
              {on && (
                <button
                  type="button"
                  aria-label={tr("Schnellfilter „{name}“ bearbeiten", { name: f.name })}
                  title={tr("Schnellfilter bearbeiten")}
                  onClick={() => startEdit(f)}
                  className="grid size-5 place-items-center rounded-full opacity-70 hover:bg-black/10 hover:opacity-100"
                >
                  <Pencil className="size-3" />
                </button>
              )}
              <button
                type="button"
                aria-label={tr("Schnellfilter „{name}“ löschen", { name: f.name })}
                title={tr("Schnellfilter löschen")}
                onClick={() =>
                  start(async () => {
                    if (!window.confirm(tr("Schnellfilter „{name}“ löschen?", { name: f.name }))) return;
                    await deleteContactFilter(f.id);
                    if (editing?.id === f.id) setEditing(null);
                    router.refresh();
                  })
                }
                className="grid size-5 place-items-center rounded-full opacity-70 hover:bg-black/10 hover:opacity-100"
              >
                <X className="size-3" />
              </button>
            </span>
          );
        })}
        <button type="button" onClick={() => setOpen(!open)} className={cn(chip(false), "border border-border bg-surface")} aria-expanded={open}>
          <Filter className="size-3.5" /> {tr("Filter")}
          {active.length > 0 && <span className="rounded-full bg-accent px-1.5 text-xs text-accent-text">{active.length}</span>}
        </button>
      </div>

      {open && (
        <form
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          {editing && (
            <p className="text-sm font-medium">
              {tr("Schnellfilter „{name}“ bearbeiten", { name: editing.name })}
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {rows.map((r, i) => (
              <li key={r.key} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,10rem)_1fr_auto] sm:items-center">
                <div className="col-span-1 grid grid-cols-2 gap-2 sm:contents">
                  <Select aria-label={tr("Feld")} value={r.field} onChange={(e) => setRow(r.key, { field: e.target.value as FilterField })}>
                    {FILTER_FIELDS.map((f) => (
                      <option key={f} value={f}>
                        {fieldLabel[f]}
                      </option>
                    ))}
                  </Select>
                  <Select aria-label={tr("Vergleich")} value={r.op} onChange={(e) => setRow(r.key, { op: e.target.value as FilterOp })}>
                    {FILTER_OPS.map((o) => (
                      <option key={o} value={o}>
                        {opLabel[o]}
                      </option>
                    ))}
                  </Select>
                </div>
                <button
                  type="button"
                  onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [emptyRow()]))}
                  aria-label={tr("Bedingung entfernen")}
                  title={tr("Bedingung entfernen")}
                  className="row-span-2 grid size-10 place-items-center self-start rounded-lg text-muted hover:bg-surface-2 hover:text-text sm:order-last sm:row-span-1"
                >
                  <X className="size-4" />
                </button>
                {NO_VALUE_OPS.includes(r.op) ? (
                  <span className="hidden sm:block" />
                ) : (
                  <Input
                    aria-label={tr("Wert")}
                    value={r.value}
                    onChange={(e) => setRow(r.key, { value: e.target.value })}
                    placeholder={r.field === "phone" ? tr("z. B. 0234") : r.field === "firstName" ? tr("z. B. Kurt") : tr("Wert")}
                    list={suggestions[r.field]?.length ? `kf-${r.field}` : undefined}
                    inputMode={r.field === "phone" || r.field === "postalCode" ? "tel" : undefined}
                    maxLength={100}
                    autoFocus={i === rows.length - 1 && rows.length > 1 && !r.value}
                  />
                )}
              </li>
            ))}
          </ul>
          {Object.entries(suggestions).map(([field, vals]) => (
            <datalist key={field} id={`kf-${field}`}>
              {vals.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            {rows.length < 8 && (
              <button type="button" onClick={() => setRows((rs) => [...rs, emptyRow()])} className="inline-flex items-center gap-1 text-sm text-accent hover:underline">
                <Plus className="size-4" /> {tr("Bedingung hinzufügen")}
              </button>
            )}
            {rows.length > 1 && (
              <label className="flex items-center gap-2 text-sm text-muted sm:ml-4">
                {tr("Treffer müssen")}
                <Select value={mode} onChange={(e) => setMode(e.target.value)} className="h-8 w-auto py-0 text-sm">
                  <option value="und">{tr("alle Bedingungen")}</option>
                  <option value="oder">{tr("mindestens eine")}</option>
                </Select>
                {tr("erfüllen")}
              </label>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <Button size="sm" type="submit" disabled={!changed && !editing}>
              {tr("Anwenden")}
            </Button>
            {(active.length > 0 || hasConds) && (
              <Button size="sm" type="button" variant="ghost" onClick={reset}>
                {tr("Zurücksetzen")}
              </Button>
            )}
            {naming ? (
              <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tr("Name des Schnellfilters")}
                  aria-label={tr("Name des Schnellfilters")}
                  maxLength={40}
                  autoFocus
                  className="h-8 w-56 text-sm"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      save();
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      setNaming(false);
                      setEditing(null);
                    }
                  }}
                />
                <Button size="sm" type="button" disabled={pending || !hasConds} onClick={save}>
                  {editing ? tr("Änderungen speichern") : tr("Speichern")}
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setNaming(false);
                    setEditing(null);
                    setError(null);
                  }}
                >
                  {tr("Abbrechen")}
                </Button>
              </div>
            ) : (
              hasConds &&
              !(activeSaved && !changed) && (
                <button
                  type="button"
                  onClick={() => {
                    setName(suggestName());
                    setNaming(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline sm:ml-auto"
                >
                  <BookmarkPlus className="size-4" /> {tr("Als Schnellfilter speichern")}
                </button>
              )
            )}
          </div>
          {error && <ErrorText>{error}</ErrorText>}
          {!editing && !naming && (
            <p className="text-xs text-muted">
              {tr("Feld wählen, Vergleich wählen, Wert eingeben. Telefonnummern werden ohne Leerzeichen verglichen, +49 zählt wie 0.")}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
