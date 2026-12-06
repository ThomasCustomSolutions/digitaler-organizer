"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, useTransition, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Badge, cn } from "@/components/ui";
import { priorityLabel, priorityTone, statusLabel } from "@/lib/todo-labels";
import { saveTodoColumns, setTodoStatus } from "./actions";
import {
  Assignees,
  DoneToggle,
  DueDate,
  OverdueMark,
  type Status,
  type TodoView,
} from "./todo-item";

type Key = "title" | "list" | "status" | "priority" | "due" | "assignee" | "createdAt";
const statusRank = { OFFEN: 0, IN_ARBEIT: 1, ERLEDIGT: 2 } as const;
const priorityRank = { HOCH: 0, MITTEL: 1, NIEDRIG: 2 } as const;

function compare(a: TodoView, b: TodoView, key: Key): number {
  switch (key) {
    case "title":
      return a.title.localeCompare(b.title, "de");
    case "status":
      return statusRank[a.status] - statusRank[b.status];
    case "priority":
      return priorityRank[a.priority] - priorityRank[b.priority];
    case "due":
      // Ohne Datum immer ans Ende
      if (!a.due || !b.due) return a.due ? -1 : b.due ? 1 : 0;
      return a.due.localeCompare(b.due);
    case "list":
      return (a.listName ?? "").localeCompare(b.listName ?? "", "de");
    case "assignee": {
      const x = a.assignees.join(", ");
      const y = b.assignees.join(", ");
      if (!x || !y) return x ? -1 : y ? 1 : 0;
      return x.localeCompare(y, "de");
    }
    case "createdAt":
      return a.createdAt.localeCompare(b.createdAt);
  }
}

// Standardbreiten (feste Tabellenaufteilung): Die Titelspalte bekommt den ganzen Rest
const COLUMNS: { key: Key; label: string; className?: string }[] = [
  { key: "title", label: "Aufgabe" },
  { key: "list", label: "Liste", className: "hidden w-36 2xl:table-cell" },
  { key: "status", label: "Status", className: "w-32" },
  { key: "priority", label: "Priorität", className: "w-24" },
  { key: "due", label: "Fällig", className: "w-44" },
  {
    key: "assignee",
    label: "Zuständig",
    className: "hidden w-40 xl:table-cell",
  },
  {
    key: "createdAt",
    label: "Angelegt",
    className: "hidden w-24 2xl:table-cell",
  },
];
/** Ersatzbreiten (px) für Spalten, die beim Ziehen gerade ausgeblendet waren */
const FALLBACK_PX: Record<Key, number> = {
  title: 360,
  list: 144,
  status: 128,
  priority: 96,
  due: 176,
  assignee: 160,
  createdAt: 96,
};
const MIN_PX = 60;

/** Listenansicht als Tabelle: Klick auf eine Spaltenüberschrift sortiert, nochmal Klick dreht um. */
export function TodoTable({
  todos,
  readOnly,
  savedWidths,
  showList = false,
  linkQuery = "",
}: {
  todos: TodoView[];
  readOnly: boolean;
  /** Gesamtübersicht: Spalte „Liste“ zeigen */
  showList?: boolean;
  /** Anhang an Links zur Aufgabe, z. B. "?zurueck=alle" */
  linkQuery?: string;
  /** Gespeicherte Spaltenbreiten des Nutzers (null = Standard) */
  savedWidths: Record<string, number> | null;
}) {
  const tr = useT();
  const [widths, setWidths] = useState<Partial<Record<Key, number>> | null>(
    savedWidths && Object.keys(savedWidths).length ? savedWidths : null,
  );
  const headRefs = useRef<Partial<Record<Key, HTMLTableCellElement | null>>>({});
  const custom = widths !== null;
  const columns = COLUMNS.filter((c) => showList || c.key !== "list");
  const widthOf = (k: Key) => widths?.[k] ?? FALLBACK_PX[k];
  // Eigene Breiten: Tabelle füllt trotzdem die ganze Breite (z. B. bei eingeklappten Listen),
  // die Titelspalte nimmt den Rest. Mindestbreite = Summe der sichtbaren Spalten, darunter wird gescrollt.
  const [minWidth, setMinWidth] = useState(0);
  useLayoutEffect(() => {
    if (!widths) return;
    const measure = () => {
      let sum = 40; // Spalte mit dem Häkchen
      for (const c of columns) {
        const el = headRefs.current[c.key];
        if (el && el.offsetParent !== null) sum += widths[c.key] ?? FALLBACK_PX[c.key];
      }
      setMinWidth(sum);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
    // columns hängt nur an showList
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widths, showList]);

  /** Spaltenrand ziehen: Breite ändern, beim Loslassen für den Nutzer speichern */
  function startResize(e: ReactPointerEvent<HTMLSpanElement>, key: Key) {
    e.preventDefault();
    e.stopPropagation();
    // Beim ersten Ziehen die aktuellen Breiten übernehmen, damit nichts springt
    const base: Partial<Record<Key, number>> = { ...(widths ?? {}) };
    if (!widths) {
      for (const c of columns) {
        const w = headRefs.current[c.key]?.offsetWidth;
        if (w) base[c.key] = w;
      }
    }
    const startX = e.clientX;
    const startW = headRefs.current[key]?.offsetWidth ?? widthOf(key);
    let latest = base;
    const move = (ev: PointerEvent) => {
      latest = { ...base, [key]: Math.max(MIN_PX, Math.round(startW + ev.clientX - startX)) };
      setWidths(latest);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.removeProperty("cursor");
      document.body.style.removeProperty("user-select");
      void saveTodoColumns(latest as Record<string, number>);
    };
    document.body.style.setProperty("cursor", "col-resize");
    document.body.style.setProperty("user-select", "none");
    setWidths(base);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function resetWidths() {
    setWidths(null);
    void saveTodoColumns(null);
  }
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({
    key: "due",
    dir: 1,
  });
  const [overrides, setOverrides] = useState<Record<string, Status>>({});
  const [, start] = useTransition();

  // Nach neuen Serverdaten die lokalen Änderungen verwerfen
  const [source, setSource] = useState(todos);
  if (source !== todos) {
    setSource(todos);
    setOverrides({});
  }

  const rows = todos
    .map((t) => (overrides[t.id] ? { ...t, status: overrides[t.id] } : t))
    .sort(
      (a, b) =>
        compare(a, b, sort.key) * sort.dir ||
        compare(a, b, "due") ||
        compare(a, b, "title"),
    );

  function change(id: string, status: Status) {
    setOverrides((o) => ({ ...o, [id]: status }));
    start(async () => {
      await setTodoStatus(id, status);
    });
  }

  // Schmaler Platz (Handy, oder PC mit Listenbereich und kleinem Fenster): Karten statt Tabelle.
  // Umschalten per Container-Abfrage auf die tatsächlich verfügbare Breite, nicht die Fensterbreite.
  return (
    <div className="@container">
      <div className="@min-[720px]:hidden">
        <label className="mb-2 flex items-center justify-end gap-2 text-xs text-muted">
          {tr("Sortieren:")}
          <select
            value={`${sort.key}:${sort.dir}`}
            onChange={(e) => {
              const [key, dir] = e.target.value.split(":");
              setSort({ key: key as Key, dir: Number(dir) as 1 | -1 });
            }}
            className="select-field h-8 appearance-none rounded-md border border-border bg-surface pr-7 pl-2 text-xs! text-text"
          >
            {columns.map((c) => (
              <option key={c.key} value={`${c.key}:${sort.key === c.key ? sort.dir : 1}`}>
                {tr(c.label)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setSort({ key: sort.key, dir: -sort.dir as 1 | -1 })}
            aria-label={sort.dir === 1 ? tr("Absteigend sortieren") : tr("Aufsteigend sortieren")}
            title={sort.dir === 1 ? tr("Absteigend sortieren") : tr("Aufsteigend sortieren")}
            className="grid size-8 place-items-center rounded-md border border-border bg-surface text-text"
          >
            {sort.dir === 1 ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
          </button>
        </label>
        <ul className="flex flex-col gap-2">
          {rows.map((t) => {
            const done = t.status === "ERLEDIGT";
            const late = t.overdue && !done;
            const locked = readOnly || !!t.readOnly;
            return (
              <li
                key={t.id}
                data-overdue={late || undefined}
                className={cn(
                  "flex items-start gap-3 rounded-xl border border-border bg-surface p-3",
                  done && "bg-success-soft/40",
                  late && "bg-danger-soft/40 shadow-[inset_3px_0_0_var(--danger)]",
                )}
              >
                <DoneToggle
                  done={done}
                  disabled={locked}
                  onToggle={() => change(t.id, done ? "OFFEN" : "ERLEDIGT")}
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-1.5">
                    {late && <OverdueMark className="mt-0.5" />}
                    <Link prefetch={false}
                      href={`/aufgaben/${t.id}${linkQuery}`}
                      className={cn(
                        "block min-w-0 font-medium break-words hyphens-auto [overflow-wrap:anywhere] hover:text-accent",
                        done && "text-muted line-through",
                      )}
                    >
                      {t.title}
                    </Link>
                  </div>
                  {showList && t.listName && (
                    <Link prefetch={false} href={`/aufgaben?liste=${t.listId}`} className="mt-0.5 block text-xs text-muted hover:text-accent">
                      {t.listName}
                    </Link>
                  )}
                  {t.notes && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{t.notes}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge tone={priorityTone[t.priority]}>{tr(priorityLabel[t.priority])}</Badge>
                    {t.dueLabel && <DueDate todo={t} done={done} className="text-xs" />}
                    {t.assignees.length > 0 && <Assignees names={t.assignees} className="text-xs" />}
                  </div>
                </div>
                <select
                  value={t.status}
                  disabled={locked}
                  onChange={(e) => change(t.id, e.target.value as Status)}
                  aria-label={tr("Status von „{title}“", { title: t.title })}
                  className="select-field h-8 shrink-0 appearance-none rounded-md border border-border bg-surface pr-7 pl-2 text-xs!"
                >
                  {Object.entries(statusLabel).map(([k, v]) => (
                    <option key={k} value={k}>
                      {tr(v)}
                    </option>
                  ))}
                </select>
              </li>
            );
          })}
        </ul>
      </div>
    <div className="hidden overflow-x-auto @min-[720px]:block">
      <table
        style={custom ? { minWidth } : undefined}
        className={cn(
          custom ? "w-full table-fixed" : "w-full min-w-[720px] table-fixed",
          "border-separate border-spacing-0 overflow-hidden rounded-xl border border-border bg-surface text-sm",
        )}
      >
        <thead>
          <tr className="bg-surface-2 text-left">
            <th className="w-10 border-b border-border px-3 py-2">
              <span className="sr-only">{tr("Erledigt")}</span>
            </th>
            {columns.map((c) => {
              const active = sort.key === c.key;
              const Icon = !active
                ? ArrowUpDown
                : sort.dir === 1
                  ? ArrowUp
                  : ArrowDown;
              return (
                <th
                  key={c.key}
                  ref={(el) => {
                    headRefs.current[c.key] = el;
                  }}
                  style={
                    custom && c.key !== "title"
                      ? { width: widthOf(c.key), minWidth: widthOf(c.key), maxWidth: widthOf(c.key) }
                      : undefined
                  }
                  aria-sort={
                    active
                      ? sort.dir === 1
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                  className={cn(
                    "relative border-b border-border px-2 py-1.5 font-semibold",
                    custom ? c.className?.replace(/\b(min-)?w-\S+/g, "") : c.className,
                  )}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSort({
                        key: c.key,
                        dir: active ? (-sort.dir as 1 | -1) : 1,
                      })
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-accent",
                      active ? "text-accent" : "text-muted",
                    )}
                  >
                    {tr(c.label)}
                    <Icon className={cn("size-3.5", !active && "opacity-50")} />
                  </button>
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    title={tr("Ziehen ändert die Breite, Doppelklick setzt alle Spalten zurück")}
                    onPointerDown={(e) => startResize(e, c.key)}
                    onDoubleClick={resetWidths}
                    className="group absolute inset-y-0 -right-1 z-10 flex w-2.5 cursor-col-resize touch-none justify-center"
                  >
                    <span className="my-1.5 w-0.5 rounded bg-border group-hover:bg-accent" />
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            const done = t.status === "ERLEDIGT";
            const late = t.overdue && !done;
            const locked = readOnly || !!t.readOnly;
            return (
              <tr
                key={t.id}
                data-overdue={late || undefined}
                className={cn(
                  "align-top hover:bg-surface-2/60",
                  done && "bg-success-soft/40",
                  late && "bg-danger-soft/40",
                )}
              >
                <td
                  className={cn(
                    "border-b border-border px-3 py-2.5",
                    // Roter Streifen links markiert überfällige Zeilen
                    late && "shadow-[inset_3px_0_0_var(--danger)]",
                  )}
                >
                  <DoneToggle
                    done={done}
                    disabled={locked}
                    onToggle={() => change(t.id, done ? "OFFEN" : "ERLEDIGT")}
                    className="mt-0.5"
                  />
                </td>
                <td className="border-b border-border px-3 py-2.5">
                  <div className="flex items-start gap-1.5">
                    {late && <OverdueMark className="mt-0.5" />}
                    <Link prefetch={false}
                      href={`/aufgaben/${t.id}${linkQuery}`}
                      className={cn(
                        "block min-w-0 font-medium break-words hyphens-auto [overflow-wrap:anywhere] hover:text-accent",
                        done && "text-muted line-through",
                      )}
                    >
                      {t.title}
                    </Link>
                  </div>
                  {showList && t.listName && (
                    <Link prefetch={false} href={`/aufgaben?liste=${t.listId}`} className="mt-0.5 block text-xs text-muted hover:text-accent 2xl:hidden">
                      {t.listName}
                    </Link>
                  )}
                  {t.notes && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted">
                      {t.notes}
                    </p>
                  )}
                  {t.assignees.length > 0 && (
                    <div className="mt-1 xl:hidden">
                      <Assignees names={t.assignees} />
                    </div>
                  )}
                </td>
                {showList && (
                  <td className="hidden border-b border-border px-3 py-2.5 2xl:table-cell">
                    <Link prefetch={false} href={`/aufgaben?liste=${t.listId}`} className="text-sm text-muted hover:text-accent">
                      {t.listName}
                    </Link>
                  </td>
                )}
                <td className="border-b border-border px-3 py-2">
                  <select
                    value={t.status}
                    disabled={locked}
                    onChange={(e) => change(t.id, e.target.value as Status)}
                    aria-label={tr("Status von „{title}“", { title: t.title })}
                    className="select-field h-8 w-full min-w-24 appearance-none rounded-md border border-border bg-surface pr-7 pl-2 text-xs!"
                  >
                    {Object.entries(statusLabel).map(([k, v]) => (
                      <option key={k} value={k}>
                        {tr(v)}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="border-b border-border px-3 py-2.5">
                  <Badge tone={priorityTone[t.priority]}>
                    {tr(priorityLabel[t.priority])}
                  </Badge>
                </td>
                <td className="border-b border-border px-3 py-2">
                  <DueDate todo={t} done={done} />
                </td>
                <td className="hidden border-b border-border px-3 py-2.5 xl:table-cell">
                  {t.assignees.length ? (
                    <Assignees names={t.assignees} />
                  ) : (
                    <span className="text-muted">–</span>
                  )}
                </td>
                <td className="hidden border-b border-border px-3 py-2.5 text-xs text-muted 2xl:table-cell">
                  {t.createdAt.slice(8, 10)}.{t.createdAt.slice(5, 7)}.
                  {t.createdAt.slice(0, 4)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted">
        {tr("Spaltenkopf anklicken zum Sortieren, Rand ziehen für die Breite (Doppelklick setzt zurück)")}
      </p>
    </div>
    </div>
  );
}
