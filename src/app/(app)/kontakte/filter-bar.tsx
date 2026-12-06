"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BookmarkPlus, Filter, X } from "lucide-react";
import { Button, ErrorText, Input, Select, cn } from "@/components/ui";
import { filterQuery, type ContactFilter, type ContactFilterParams } from "@/lib/contact-filters";
import { deleteContactFilter, saveContactFilter } from "./actions";

const chip = (active: boolean) =>
  cn(
    "inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-medium",
    active ? "bg-accent text-accent-text" : "bg-surface-2 text-muted hover:text-text",
  );

/**
 * Ansichten (Alle, Favoriten, Team, Kontakte), eigene gespeicherte Schnellfilter und
 * die Filter Ort/Firma. Die aktuelle Auswahl lässt sich als Schnellfilter speichern.
 */
export function ContactFilterBar({
  params,
  saved,
  cities,
  companies,
}: {
  params: ContactFilterParams;
  saved: ContactFilter[];
  cities: string[];
  companies: string[];
}) {
  const tr = useT();
  const router = useRouter();
  const [open, setOpen] = useState(!!(params.ort || params.firma));
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const view = params.ansicht ?? "alle";
  const go = (p: ContactFilterParams) => {
    const qs = filterQuery(p);
    return `/kontakte${qs ? `?${qs}` : ""}`;
  };
  const same = (a: ContactFilterParams, b: ContactFilterParams) => filterQuery(a) === filterQuery(b);
  const activeSaved = saved.find((f) => same(f.params, params));
  const hasFilter = !!(params.ort || params.firma || params.q || (params.ansicht && params.ansicht !== "alle"));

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
        {saved.map((f) => (
          <span key={f.id} className={cn(chip(activeSaved?.id === f.id), "pr-1")}>
            <Link href={go(f.params)} title={tr("Eigener Schnellfilter")}>
              {f.name}
            </Link>
            <button
              type="button"
              aria-label={tr("Schnellfilter „{name}“ löschen", { name: f.name })}
              title={tr("Schnellfilter löschen")}
              onClick={() =>
                start(async () => {
                  if (!window.confirm(tr("Schnellfilter „{name}“ löschen?", { name: f.name }))) return;
                  await deleteContactFilter(f.id);
                  router.refresh();
                })
              }
              className="grid size-5 place-items-center rounded-full opacity-70 hover:bg-black/10 hover:opacity-100"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <button type="button" onClick={() => setOpen(!open)} className={cn(chip(false), "border border-border bg-surface")} aria-expanded={open}>
          <Filter className="size-3.5" /> {tr("Filter")}
          {(params.ort || params.firma) && <span className="size-1.5 rounded-full bg-accent" />}
        </button>
      </div>

      {open && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-surface p-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            router.push(go({ ...params, ort: String(fd.get("ort") || "") || undefined, firma: String(fd.get("firma") || "") || undefined }));
          }}
        >
          <label className="flex min-w-36 flex-1 flex-col text-sm">
            <span className="mb-1 font-medium">{tr("Ort")}</span>
            <Select name="ort" defaultValue={params.ort ?? ""} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
              <option value="">{tr("Alle Orte")}</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex min-w-36 flex-1 flex-col text-sm">
            <span className="mb-1 font-medium">{tr("Firma")}</span>
            <Select name="firma" defaultValue={params.firma ?? ""} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
              <option value="">{tr("Alle Firmen")}</option>
              {companies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </label>
          {(params.ort || params.firma) && (
            <Link href={go({ ...params, ort: undefined, firma: undefined })} className="h-10 px-2 text-sm leading-10 text-muted hover:text-text">
              {tr("Zurücksetzen")}
            </Link>
          )}
        </form>
      )}

      {hasFilter && !activeSaved && (
        <div className="flex flex-wrap items-center gap-2">
          {naming ? (
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                  const r = await saveContactFilter(name, params as Record<string, string>);
                  if (r.error) return setError(r.error);
                  setError(null);
                  setNaming(false);
                  setName("");
                  router.refresh();
                });
              }}
            >
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={params.ort ? tr("z. B. Alle aus {ort}", { ort: params.ort }) : tr("Name des Schnellfilters")}
                aria-label={tr("Name des Schnellfilters")}
                maxLength={40}
                autoFocus
                className="h-8 w-56 text-sm"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    setNaming(false);
                  }
                }}
              />
              <Button size="sm" type="submit" disabled={pending}>
                {tr("Speichern")}
              </Button>
              <Button size="sm" type="button" variant="ghost" onClick={() => setNaming(false)}>
                {tr("Abbrechen")}
              </Button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setName(params.ort ? tr("Alle aus {ort}", { ort: params.ort }) : params.firma ? params.firma : "");
                setNaming(true);
              }}
              className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline"
            >
              <BookmarkPlus className="size-4" /> {tr("Als Schnellfilter speichern")}
            </button>
          )}
          {error && <ErrorText>{error}</ErrorText>}
        </div>
      )}
    </div>
  );
}
