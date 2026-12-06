"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BarChart3, BookmarkPlus, ChartPie, LineChart as LineIcon, Loader2, Table2, X } from "lucide-react";
import { BarChart, ExportButtons, LineChart, PieChart } from "@/components/charts";
import { Button, Card, ErrorText, Input, Select, cn } from "@/components/ui";
import { percent } from "@/lib/chart-export";
import {
  DISPLAYS,
  EVENT_ROLES,
  GROUPINGS,
  SOURCES,
  TASK_DATES,
  TASK_PRIORITY,
  TASK_STATUS,
  TIME_GROUPS,
  TIME_RANGES,
  parseReport,
  reportHref,
  sameReport,
  type ReportParams,
  type ReportResult,
  type SavedReport,
} from "@/lib/reports";
import type { ReportOptions } from "@/server/reports";
import { deleteReport, saveReport } from "./actions";

const chip = (active: boolean) =>
  cn(
    "inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-medium",
    active ? "bg-accent text-accent-text" : "bg-surface-2 text-muted hover:text-text",
  );
const toggle = (on: boolean) =>
  cn(
    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition",
    on ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface text-muted hover:text-text",
  );
const DISPLAY_ICON = { tabelle: Table2, balken: BarChart3, torte: ChartPie, linie: LineIcon } as const;

export function ReportBuilder({
  params,
  savedId,
  saved,
  options,
  result,
  meId,
}: {
  params: ReportParams;
  savedId?: string;
  saved: SavedReport[];
  options: ReportOptions;
  result: ReportResult;
  meId: string;
}) {
  const tr = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const current = saved.find((s) => s.id === savedId);
  const activeSaved = saved.find((s) => sameReport(s.params, params));
  const changedSaved = current && !sameReport(current.params, params);

  /** Einstellung ändern und sofort neu auswerten */
  const set = (patch: Partial<Record<keyof ReportParams, string | undefined>>) => {
    const raw: Record<string, unknown> = { ...params, ...patch };
    // Beim Wechsel der Quelle die quellenspezifischen Filter verwerfen
    if (patch.q && patch.q !== params.q) {
      for (const k of ["status", "prio", "liste", "ueber", "rolle", "kat", "raum", "wert", "nach", "als", "bezug"]) delete raw[k];
    }
    if (patch.nach && TIME_GROUPS.includes(patch.nach) !== TIME_GROUPS.includes(params.nach) && !patch.als) {
      raw.als = TIME_GROUPS.includes(patch.nach) ? "linie" : params.als === "linie" ? "balken" : params.als;
    }
    const next = parseReport(raw);
    start(() => router.replace(reportHref(next, savedId), { scroll: false }));
  };
  const toggleIn = (key: "status" | "prio" | "rolle", all: readonly { key: string }[], k: string, fallback: string[]) => {
    const cur = new Set((params[key] ?? fallback.join(",")).split(",").filter(Boolean));
    if (cur.has(k)) cur.delete(k);
    else cur.add(k);
    if (!cur.size) return; // mindestens einer bleibt an
    const v = all.map((a) => a.key).filter((x) => cur.has(x));
    set({ [key]: v.length === all.length && key !== "rolle" ? undefined : v.join(",") });
  };

  const save = (id?: string) =>
    start(async () => {
      const r = await saveReport(name || current?.name || "", params, id);
      if (r.error) return setError(r.error);
      setError(null);
      setNaming(false);
      setName("");
      router.replace(reportHref(params, r.id), { scroll: false });
      router.refresh();
    });

  const groups = GROUPINGS[params.q];
  const isTime = TIME_GROUPS.includes(params.nach);
  const statusOn = new Set((params.status ?? TASK_STATUS.map((s) => s.key).join(",")).split(","));
  const prioOn = new Set((params.prio ?? TASK_PRIORITY.map((s) => s.key).join(",")).split(","));
  const rolesOn = new Set((params.rolle ?? "").split(","));
  const others = options.persons.filter((p) => p.id !== meId);

  return (
    <div className="flex flex-col gap-4">
      {/* Gespeicherte Auswertungen */}
      <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {saved.length === 0 && <span className="text-sm text-muted">{tr("Noch keine gespeicherten Auswertungen.")}</span>}
        {saved.map((s) => (
          <span key={s.id} className={cn(chip(activeSaved?.id === s.id), "pr-1")}>
            <Link href={reportHref(s.params, s.id)} prefetch={false} scroll={false}>
              {s.name}
            </Link>
            <button
              type="button"
              aria-label={tr("Auswertung „{name}“ löschen", { name: s.name })}
              title={tr("Auswertung löschen")}
              onClick={() =>
                start(async () => {
                  if (!window.confirm(tr("Auswertung „{name}“ löschen?", { name: s.name }))) return;
                  await deleteReport(s.id);
                  if (s.id === savedId) router.replace(reportHref(params), { scroll: false });
                  router.refresh();
                })
              }
              className="grid size-5 place-items-center rounded-full opacity-70 hover:bg-black/10 hover:opacity-100"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>

      {/* Bausteine */}
      <Card className="p-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Labeled label={tr("Was")}>
            <Select value={params.q} onChange={(e) => set({ q: e.target.value })}>
              {SOURCES.filter((s) => options.sources.includes(s.key)).map((s) => (
                <option key={s.key} value={s.key}>
                  {tr(s.label)}
                </option>
              ))}
            </Select>
          </Labeled>
          <Labeled label={params.q === "aufgaben" ? tr("Für wen (zuständig)") : params.q === "termine" ? tr("Für wen (beteiligt)") : tr("Von wem")}>
            <Select value={params.wer} onChange={(e) => set({ wer: e.target.value })}>
              <option value="ich">{tr("Ich")}</option>
              <option value="alle">{tr("Alle Nutzer")}</option>
              {others.length > 0 && (
                <optgroup label={tr("Person")}>
                  {others.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </Select>
          </Labeled>
          <Labeled label={tr("Zeitraum")}>
            <Select value={params.zeit} onChange={(e) => set({ zeit: e.target.value })}>
              {TIME_RANGES.map((t) => (
                <option key={t.key} value={t.key}>
                  {tr(t.label)}
                </option>
              ))}
            </Select>
          </Labeled>
          {params.q === "aufgaben" ? (
            <Labeled label={tr("Zeitraum bezieht sich auf")}>
              <Select value={params.bezug} onChange={(e) => set({ bezug: e.target.value })} disabled={params.zeit === "alle"}>
                {TASK_DATES.map((d) => (
                  <option key={d.key} value={d.key}>
                    {tr(d.label)}
                  </option>
                ))}
              </Select>
            </Labeled>
          ) : (
            <Labeled label={tr("Gruppieren nach")}>
              <GroupSelect groups={groups} value={params.nach} onChange={(v) => set({ nach: v })} />
            </Labeled>
          )}
          {params.zeit === "eigen" && (
            <div className="col-span-2 grid grid-cols-2 gap-3">
              <Labeled label={tr("Von")}>
                <Input type="date" value={params.von ?? ""} onChange={(e) => set({ von: e.target.value || undefined })} />
              </Labeled>
              <Labeled label={tr("Bis")}>
                <Input type="date" value={params.bis ?? ""} onChange={(e) => set({ bis: e.target.value || undefined })} />
              </Labeled>
            </div>
          )}
          {params.q === "aufgaben" && (
            <>
              <Labeled label={tr("Gruppieren nach")}>
                <GroupSelect groups={groups} value={params.nach} onChange={(v) => set({ nach: v })} />
              </Labeled>
              <Labeled label={tr("Liste")}>
                <Select value={params.liste ?? ""} onChange={(e) => set({ liste: e.target.value || undefined })}>
                  <option value="">{tr("Alle Listen")}</option>
                  {options.lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </Select>
              </Labeled>
            </>
          )}
          {params.q === "termine" && (
            <>
              <Labeled label={tr("Kategorie")}>
                <Select value={params.kat ?? ""} onChange={(e) => set({ kat: e.target.value || undefined })}>
                  <option value="">{tr("Alle Kategorien")}</option>
                  {options.categories.map((c) => (
                    <option key={c.value} value={c.value}>
                      {tr(c.label)}
                    </option>
                  ))}
                  <option value="ohne">{tr("Ohne Kategorie")}</option>
                </Select>
              </Labeled>
              {options.rooms.length > 0 && (
                <Labeled label={tr("Raum")}>
                  <Select value={params.raum ?? ""} onChange={(e) => set({ raum: e.target.value || undefined })}>
                    <option value="">{tr("Alle Räume")}</option>
                    {options.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                </Labeled>
              )}
            </>
          )}
          {params.q === "dokumente" && (
            <Labeled label={tr("Wert")}>
              <Select value={params.wert ?? "anzahl"} onChange={(e) => set({ wert: e.target.value === "groesse" ? "groesse" : undefined })}>
                <option value="anzahl">{tr("Anzahl Dateien")}</option>
                <option value="groesse">{tr("Speicherplatz")}</option>
              </Select>
            </Labeled>
          )}
        </div>

        {/* Filter als Schalter */}
        {(params.q === "aufgaben" || (params.q === "termine" && params.wer === "ich")) && (
          <div className="mt-4 flex flex-col gap-2 border-t border-border pt-3">
            {params.q === "aufgaben" && (
              <>
                <FilterRow label={tr("Status")}>
                  {TASK_STATUS.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      aria-pressed={statusOn.has(s.key)}
                      className={toggle(statusOn.has(s.key))}
                      onClick={() => toggleIn("status", TASK_STATUS, s.key, TASK_STATUS.map((x) => x.key))}
                    >
                      {tr(s.label)}
                    </button>
                  ))}
                </FilterRow>
                <FilterRow label={tr("Priorität")}>
                  {TASK_PRIORITY.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      aria-pressed={prioOn.has(s.key)}
                      className={toggle(prioOn.has(s.key))}
                      onClick={() => toggleIn("prio", TASK_PRIORITY, s.key, TASK_PRIORITY.map((x) => x.key))}
                    >
                      {tr(s.label)}
                    </button>
                  ))}
                  <label className="ml-1 inline-flex items-center gap-2 text-sm text-muted">
                    <input type="checkbox" checked={!!params.ueber} onChange={(e) => set({ ueber: e.target.checked ? "1" : undefined })} />
                    {tr("nur überfällige")}
                  </label>
                </FilterRow>
              </>
            )}
            {params.q === "termine" && params.wer === "ich" && (
              <FilterRow label={tr("Termine:")}>
                {EVENT_ROLES.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    aria-pressed={rolesOn.has(r.key)}
                    className={toggle(rolesOn.has(r.key))}
                    onClick={() => toggleIn("rolle", EVENT_ROLES, r.key, ["meine", "teilnehmer"])}
                  >
                    {tr(r.label)}
                  </button>
                ))}
              </FilterRow>
            )}
          </div>
        )}

        {/* Darstellung und Speichern */}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-3">
          <div className="flex rounded-lg border border-border bg-surface p-0.5" role="group" aria-label={tr("Darstellung")}>
            {DISPLAYS.map((d) => {
              const Icon = DISPLAY_ICON[d.key];
              const off = d.key === "linie" && !isTime;
              return (
                <button
                  key={d.key}
                  type="button"
                  aria-pressed={params.als === d.key}
                  aria-label={tr(d.label)}
                  disabled={off}
                  title={off ? tr("Linie gibt es bei Gruppierung nach Tag, Woche oder Monat") : undefined}
                  onClick={() => set({ als: d.key })}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm disabled:opacity-40",
                    params.als === d.key ? "bg-accent-soft font-medium text-accent" : "text-muted hover:text-text",
                  )}
                >
                  <Icon className="size-4" /> <span className="hidden sm:inline">{tr(d.label)}</span>
                </button>
              );
            })}
          </div>
          {pending && <Loader2 className="size-4 animate-spin text-muted" aria-label={tr("Wird berechnet …")} />}
          <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
            {naming ? (
              <>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tr("Name der Auswertung")}
                  aria-label={tr("Name der Auswertung")}
                  maxLength={50}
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
                    }
                  }}
                />
                <Button size="sm" type="button" disabled={pending || !name.trim()} onClick={() => save()}>
                  {tr("Speichern")}
                </Button>
                <Button size="sm" type="button" variant="ghost" onClick={() => setNaming(false)}>
                  {tr("Abbrechen")}
                </Button>
              </>
            ) : (
              <>
                {changedSaved && (
                  <Button size="sm" type="button" variant="secondary" disabled={pending} onClick={() => save(current.id)}>
                    {tr("Änderungen an „{name}“ speichern", { name: current.name })}
                  </Button>
                )}
                {!activeSaved && (
                  <Button
                    size="sm"
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setName(result.title);
                      setNaming(true);
                      setError(null);
                    }}
                  >
                    <BookmarkPlus className="size-4" /> {changedSaved ? tr("Als neue speichern") : tr("Auswertung speichern")}
                  </Button>
                )}
              </>
            )}
          </div>
          {error && <ErrorText>{error}</ErrorText>}
        </div>
      </Card>

      <ReportView result={result} display={params.als} />
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="truncate text-sm font-medium" title={label}>
        {label}
      </span>
      {children}
    </label>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-20 shrink-0 text-sm text-muted">{label}</span>
      {children}
    </div>
  );
}

function GroupSelect({ groups, value, onChange }: { groups: { key: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  const tr = useT();
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      {groups.map((g) => (
        <option key={g.key} value={g.key}>
          {tr(g.label)}
        </option>
      ))}
    </Select>
  );
}

/** Ergebnis als Tabelle oder Diagramm, mit Gesamt, Hinweisen und Export */
function ReportView({ result: r, display }: { result: ReportResult; display: ReportParams["als"] }) {
  const tr = useT();
  const format = (v: number) => (r.unit === "bytes" ? tr.bytes(v) : tr.num(v));
  const empty = r.total === 0;
  const items = r.rows.map((x) => ({ label: x.label, value: x.value }));
  const kind = display === "linie" && !r.time ? "balken" : display;
  // „Ohne Datum“ passt nicht auf die Zeitachse der Linie (steht in Tabelle und Gesamt)
  const line = r.rows.filter((x) => x.key !== "__ohne__");
  return (
    <Card className="min-w-0 p-4">
      <div className="mb-3 flex flex-wrap items-start gap-x-4 gap-y-1">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{r.title}</h2>
          <p className="text-xs text-muted">{r.subtitle}</p>
        </div>
        <ExportButtons
          spec={{
            title: r.title,
            subtitle: r.subtitle,
            kind,
            head: [r.groupLabel || r.title, r.valueLabel],
            rows: (kind === "linie" ? line : r.rows).map((x) => ({ label: x.label, short: x.short, values: [x.value] })),
            format,
            footer: `${tr("Gesamt")}: ${format(r.total)}`,
            notes: r.notes,
            share: !r.time,
            shareLabel: tr("Anteil"),
          }}
        />
      </div>
      {empty ? (
        <p className="py-10 text-center text-sm text-muted">{tr("Keine Einträge für diese Auswahl.")}</p>
      ) : kind === "tabelle" ? (
        <div className="max-h-[32rem] overflow-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-surface-2">
              <tr>
                <th className="px-3 py-2 font-medium">{r.groupLabel || r.title}</th>
                <th className="px-3 py-2 text-right font-medium">{r.valueLabel}</th>
                {!r.time && <th className="px-3 py-2 text-right font-medium">{tr("Anteil")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {r.rows.map((x) => (
                <tr key={x.key}>
                  <td className="px-3 py-1.5">{x.label}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{format(x.value)}</td>
                  {!r.time && <td className="px-3 py-1.5 text-right text-muted tabular-nums">{percent(x.value, r.rows.reduce((s, y) => s + y.value, 0), tr.intl)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : kind === "torte" ? (
        <PieChart items={items} unit={r.unit} valueLabel={r.valueLabel} />
      ) : kind === "linie" ? (
        <LineChart
          labels={line.map((x) => x.short ?? x.label)}
          longLabels={line.map((x) => x.label)}
          series={[{ label: r.valueLabel, values: line.map((x) => x.value) }]}
        />
      ) : (
        <BarChart items={items} unit={r.unit} valueLabel={r.valueLabel} />
      )}
      <p className="mt-3 text-sm font-medium">
        {tr("Gesamt")}: <span className="tabular-nums">{format(r.total)}</span>
      </p>
      {r.notes.map((n) => (
        <p key={n} className="mt-1 text-xs text-muted">
          {n}
        </p>
      ))}
    </Card>
  );
}
