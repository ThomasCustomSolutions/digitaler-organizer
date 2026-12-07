"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import {
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, RotateCcw } from "lucide-react";
import { Badge, cn } from "@/components/ui";
import { priorityLabel, priorityTone, statusLabel } from "@/lib/todo-labels";
import {
  isDefaultOrder,
  MIN_COLUMN_PX,
  normalizeOrder,
  parseTodoColumns,
  type TodoColumnKey as Key,
} from "@/lib/todo-columns";
import { saveTodoColumns, setTodoStatus } from "./actions";
import {
  Assignees,
  DoneToggle,
  DueDate,
  OverdueMark,
  type Status,
  type TodoView,
} from "./todo-item";

const priorityRank = { HOCH: 0, MITTEL: 1, NIEDRIG: 2 } as const;

function compare(a: TodoView, b: TodoView, key: Key): number {
  switch (key) {
    case "title":
      return a.title.localeCompare(b.title, "de");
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

/**
 * Spalten der Tabelle. Die Titelspalte hat keine Breite und bekommt den ganzen Rest.
 * Ausblenden richtet sich nach der Breite der Tabelle selbst (Container-Abfrage), nicht nach dem Fenster:
 * So bleibt „Zuständig“ auch mit eingeblendetem Listenbereich sichtbar, solange Platz ist.
 * Der Status steht nicht mehr als eigene Spalte da (Häkchen = erledigt, „In Arbeit“ als Hinweis am Titel).
 */
const COLUMNS: Record<Key, { label: string; className?: string }> = {
  title: { label: "Aufgabe" },
  list: { label: "Liste", className: "hidden w-36 @min-[1000px]:table-cell" },
  priority: { label: "Priorität", className: "w-28" },
  due: { label: "Fällig", className: "w-48" },
  assignee: { label: "Zuständig", className: "hidden w-48 @min-[800px]:table-cell" },
  createdAt: { label: "Angelegt", className: "hidden w-28 @min-[1100px]:table-cell" },
};
/** Ersatzbreiten (px) für Spalten, die beim Ziehen gerade ausgeblendet waren */
const FALLBACK_PX: Record<Key, number> = {
  title: 360,
  list: 144,
  priority: 112,
  due: 192,
  assignee: 192,
  createdAt: 112,
};

/** Hinweis „In Arbeit“ am Titel (ersetzt die frühere Status-Spalte) */
function InProgress({ status }: { status: Status }) {
  const tr = useT();
  if (status !== "IN_ARBEIT") return null;
  return (
    <Badge tone="warning" className="mt-0.5 shrink-0 whitespace-nowrap">
      {tr(statusLabel.IN_ARBEIT)}
    </Badge>
  );
}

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
  /** Gespeicherte Spalten des Nutzers (Breiten und Reihenfolge, null = Standard) */
  savedWidths: unknown;
}) {
  const tr = useT();
  const [initial] = useState(() => parseTodoColumns(savedWidths));
  const [widths, setWidths] = useState<Partial<Record<Key, number>> | null>(
    Object.keys(initial.widths).length ? initial.widths : null,
  );
  const [order, setOrder] = useState<Key[]>(initial.order);
  const headRefs = useRef<Partial<Record<Key, HTMLTableCellElement | null>>>({});
  const resizing = useRef(false);
  const [dragKey, setDragKey] = useState<Key | null>(null);
  const [dropAt, setDropAt] = useState<{ key: Key; after: boolean } | null>(null);
  const custom = widths !== null;
  const columns = order.filter((k) => showList || k !== "list");
  const widthOf = (k: Key) => widths?.[k] ?? FALLBACK_PX[k];
  // Eigene Breiten: Tabelle füllt trotzdem die ganze Breite (z. B. bei eingeklappten Listen),
  // die Titelspalte nimmt den Rest. Mindestbreite = Summe der sichtbaren Spalten, darunter wird gescrollt.
  const [minWidth, setMinWidth] = useState(0);
  useLayoutEffect(() => {
    if (!widths) return;
    const measure = () => {
      let sum = 40 + 200; // Spalte mit dem Häkchen + Mindestplatz für den Titel
      for (const k of columns) {
        const el = headRefs.current[k];
        if (k !== "title" && el && el.offsetParent !== null) sum += widths[k] ?? FALLBACK_PX[k];
      }
      setMinWidth(sum);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
    // columns hängt nur an order und showList
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widths, order, showList]);

  const save = (w: Partial<Record<Key, number>> | null, o: Key[]) =>
    void saveTodoColumns({ widths: (w ?? {}) as Record<string, number>, order: o });

  /** Spaltenrand ziehen: Breite ändern, beim Loslassen für den Nutzer speichern */
  function startResize(e: ReactPointerEvent<HTMLSpanElement>, key: Key) {
    e.preventDefault();
    e.stopPropagation();
    resizing.current = true;
    // Beim ersten Ziehen die aktuellen Breiten übernehmen, damit nichts springt
    const base: Partial<Record<Key, number>> = { ...(widths ?? {}) };
    if (!widths) {
      for (const k of columns) {
        const w = headRefs.current[k]?.offsetWidth;
        if (w && k !== "title") base[k] = w;
      }
    }
    const startX = e.clientX;
    const startW = headRefs.current[key]?.offsetWidth ?? widthOf(key);
    let latest = base;
    const move = (ev: PointerEvent) => {
      latest = { ...base, [key]: Math.max(MIN_COLUMN_PX, Math.round(startW + ev.clientX - startX)) };
      setWidths(latest);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.style.removeProperty("cursor");
      document.body.style.removeProperty("user-select");
      resizing.current = false;
      save(latest, order);
    };
    document.body.style.setProperty("cursor", "col-resize");
    document.body.style.setProperty("user-select", "none");
    setWidths(base);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  function resetColumns() {
    const o = normalizeOrder([]);
    setWidths(null);
    setOrder(o);
    void saveTodoColumns(null);
  }

  /** Spalte `key` vor bzw. hinter die Spalte `target` setzen und speichern */
  function moveColumn(key: Key, target: Key, after: boolean) {
    if (key === target) return;
    const next = order.filter((k) => k !== key);
    const i = next.indexOf(target);
    next.splice(after ? i + 1 : i, 0, key);
    setOrder(next);
    save(widths, next);
  }

  /** Tastatur: Alt + Pfeil links/rechts verschiebt die Spalte */
  function keyMove(e: ReactKeyboardEvent, key: Key) {
    if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const visible = columns.filter((k) => headRefs.current[k]?.offsetParent !== null);
    const i = visible.indexOf(key);
    const j = e.key === "ArrowLeft" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= visible.length) return;
    moveColumn(key, visible[j], e.key === "ArrowRight");
  }

  function dragOver(e: ReactDragEvent<HTMLTableCellElement>, key: Key) {
    if (!dragKey) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const r = e.currentTarget.getBoundingClientRect();
    const after = e.clientX > r.left + r.width / 2;
    if (dropAt?.key !== key || dropAt.after !== after) setDropAt({ key, after });
  }
  function endDrag() {
    setDragKey(null);
    setDropAt(null);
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

  /** Inhalt einer Tabellenzelle je Spalte */
  function cell(t: TodoView, key: Key, done: boolean, late: boolean): ReactNode {
    switch (key) {
      case "title":
        return (
          <td key={key} className="overflow-hidden border-b border-border px-3 py-2.5">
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
              <InProgress status={t.status} />
            </div>
            {showList && t.listName && (
              <Link prefetch={false} href={`/aufgaben?liste=${t.listId}`} className="mt-0.5 block text-xs text-muted hover:text-accent @min-[1000px]:hidden">
                {t.listName}
              </Link>
            )}
            {t.notes && (
              <p className="mt-0.5 line-clamp-2 text-xs text-muted">
                {t.notes}
              </p>
            )}
            {t.assignees.length > 0 && (
              <div className="mt-1 @min-[800px]:hidden">
                <Assignees names={t.assignees} className="max-w-full" />
              </div>
            )}
          </td>
        );
      case "list":
        return showList ? (
          <td key={key} className="hidden overflow-hidden border-b border-border px-3 py-2.5 @min-[1000px]:table-cell">
            <Link prefetch={false} href={`/aufgaben?liste=${t.listId}`} className="block truncate text-sm text-muted hover:text-accent" title={t.listName ?? undefined}>
              {t.listName}
            </Link>
          </td>
        ) : null;
      case "priority":
        return (
          <td key={key} className="overflow-hidden border-b border-border px-3 py-2.5">
            <Badge tone={priorityTone[t.priority]}>
              {tr(priorityLabel[t.priority])}
            </Badge>
          </td>
        );
      case "due":
        return (
          <td key={key} className="overflow-hidden border-b border-border px-3 py-2">
            <DueDate todo={t} done={done} className="max-w-full flex-wrap gap-x-1.5 gap-y-0" />
          </td>
        );
      case "assignee":
        return (
          <td key={key} className="hidden overflow-hidden border-b border-border px-3 py-2.5 @min-[800px]:table-cell">
            {t.assignees.length ? (
              <Assignees names={t.assignees} className="max-w-full" />
            ) : (
              <span className="text-muted">–</span>
            )}
          </td>
        );
      case "createdAt":
        return (
          <td key={key} className="hidden overflow-hidden border-b border-border px-3 py-2.5 text-xs text-muted @min-[1100px]:table-cell">
            {t.createdAt.slice(8, 10)}.{t.createdAt.slice(5, 7)}.
            {t.createdAt.slice(0, 4)}
          </td>
        );
    }
  }

  const changed = custom || !isDefaultOrder(order);

  // Schmaler Platz (Handy, oder PC mit Listenbereich und kleinem Fenster): Karten statt Tabelle.
  // Umschalten per Container-Abfrage auf die tatsächlich verfügbare Breite, nicht die Fensterbreite.
  return (
    <div className="@container">
      <div className="@min-[600px]:hidden">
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
            {columns.map((k) => (
              <option key={k} value={`${k}:${sort.key === k ? sort.dir : 1}`}>
                {tr(COLUMNS[k].label)}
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
                    <InProgress status={t.status} />
                    <Badge tone={priorityTone[t.priority]}>{tr(priorityLabel[t.priority])}</Badge>
                    {t.dueLabel && <DueDate todo={t} done={done} className="text-xs" />}
                    {t.assignees.length > 0 && <Assignees names={t.assignees} className="max-w-full text-xs" />}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    <div className="hidden overflow-x-auto @min-[600px]:block">
      <table
        style={custom ? { minWidth } : undefined}
        className={cn(
          custom ? "w-full table-fixed" : "w-full min-w-[600px] table-fixed",
          "border-separate border-spacing-0 overflow-hidden rounded-xl border border-border bg-surface text-sm",
        )}
      >
        <thead>
          <tr className="bg-surface-2 text-left">
            <th className="w-10 border-b border-border px-3 py-2">
              <span className="sr-only">{tr("Erledigt")}</span>
            </th>
            {columns.map((key) => {
              const c = COLUMNS[key];
              const active = sort.key === key;
              const Icon = !active
                ? ArrowUpDown
                : sort.dir === 1
                  ? ArrowUp
                  : ArrowDown;
              const drop = dropAt?.key === key && dragKey !== key ? (dropAt.after ? "after" : "before") : null;
              return (
                <th
                  key={key}
                  ref={(el) => {
                    headRefs.current[key] = el;
                  }}
                  data-column={key}
                  draggable
                  onDragStart={(e) => {
                    if (resizing.current) {
                      e.preventDefault();
                      return;
                    }
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", key);
                    setDragKey(key);
                  }}
                  onDragOver={(e) => dragOver(e, key)}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragKey && dropAt) moveColumn(dragKey, dropAt.key, dropAt.after);
                    endDrag();
                  }}
                  onDragEnd={endDrag}
                  style={
                    custom && key !== "title"
                      ? { width: widthOf(key), minWidth: widthOf(key), maxWidth: widthOf(key) }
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
                    "relative cursor-grab border-b border-border px-2 py-1.5 font-semibold active:cursor-grabbing",
                    custom ? c.className?.replace(/(^|\s)(min-)?w-\S+/g, " ") : c.className,
                    dragKey === key && "opacity-50",
                    drop === "before" && "shadow-[inset_3px_0_0_var(--accent)]",
                    drop === "after" && "shadow-[inset_-3px_0_0_var(--accent)]",
                  )}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSort({
                        key,
                        dir: active ? (-sort.dir as 1 | -1) : 1,
                      })
                    }
                    onKeyDown={(e) => keyMove(e, key)}
                    title={tr("Klick sortiert, Ziehen verschiebt die Spalte (Tastatur: Alt + Pfeil)")}
                    className={cn(
                      "inline-flex max-w-full items-center gap-1 truncate rounded px-1 py-0.5 hover:text-accent",
                      active ? "text-accent" : "text-muted",
                    )}
                  >
                    <span className="truncate">{tr(c.label)}</span>
                    <Icon className={cn("size-3.5 shrink-0", !active && "opacity-50")} />
                  </button>
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    title={tr("Ziehen ändert die Breite, Doppelklick setzt alle Spalten zurück")}
                    onPointerDown={(e) => startResize(e, key)}
                    onDoubleClick={resetColumns}
                    onDragStart={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    className="group absolute inset-y-0 right-0 z-10 flex w-3 cursor-col-resize touch-none justify-center"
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
                {columns.map((key) => cell(t, key, done, late))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span>{tr("Spaltenkopf anklicken zum Sortieren, ziehen zum Verschieben, Rand ziehen für die Breite")}</span>
        {changed && (
          <button type="button" onClick={resetColumns} className="inline-flex items-center gap-1 text-accent hover:underline">
            <RotateCcw className="size-3" /> {tr("Spalten zurücksetzen")}
          </button>
        )}
      </p>
    </div>
    </div>
  );
}
