"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Badge, cn } from "@/components/ui";
import { priorityLabel, priorityTone, statusLabel } from "@/lib/todo-labels";
import { setTodoStatus } from "./actions";
import {
  Assignee,
  DoneToggle,
  DueDate,
  type Status,
  type TodoView,
} from "./todo-item";

type Key = "title" | "status" | "priority" | "due" | "assignee" | "createdAt";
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
    case "assignee":
      if (!a.assigneeName || !b.assigneeName)
        return a.assigneeName ? -1 : b.assigneeName ? 1 : 0;
      return a.assigneeName.localeCompare(b.assigneeName, "de");
    case "createdAt":
      return a.createdAt.localeCompare(b.createdAt);
  }
}

const COLUMNS: { key: Key; label: string; className?: string }[] = [
  { key: "title", label: "Aufgabe" },
  { key: "status", label: "Status", className: "w-34" },
  { key: "priority", label: "Priorität", className: "w-26" },
  { key: "due", label: "Fällig", className: "w-44" },
  {
    key: "assignee",
    label: "Zuständig",
    className: "hidden w-40 xl:table-cell",
  },
  {
    key: "createdAt",
    label: "Angelegt",
    className: "hidden w-26 2xl:table-cell",
  },
];

/** Listenansicht als Tabelle: Klick auf eine Spaltenüberschrift sortiert, nochmal Klick dreht um. */
export function TodoTable({
  todos,
  readOnly,
}: {
  todos: TodoView[];
  readOnly: boolean;
}) {
  const tr = useT();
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

  return (
    <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <table className="w-full min-w-[620px] border-separate border-spacing-0 overflow-hidden rounded-xl border border-border bg-surface text-sm">
        <thead>
          <tr className="bg-surface-2 text-left">
            <th className="w-10 border-b border-border px-3 py-2">
              <span className="sr-only">{tr("Erledigt")}</span>
            </th>
            {COLUMNS.map((c) => {
              const active = sort.key === c.key;
              const Icon = !active
                ? ArrowUpDown
                : sort.dir === 1
                  ? ArrowUp
                  : ArrowDown;
              return (
                <th
                  key={c.key}
                  aria-sort={
                    active
                      ? sort.dir === 1
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                  className={cn(
                    "border-b border-border px-2 py-1.5 font-semibold",
                    c.className,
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
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            const done = t.status === "ERLEDIGT";
            return (
              <tr
                key={t.id}
                className={cn(
                  "align-top hover:bg-surface-2/60",
                  done && "bg-success-soft/40",
                )}
              >
                <td className="border-b border-border px-3 py-2.5">
                  <DoneToggle
                    done={done}
                    disabled={readOnly}
                    onToggle={() => change(t.id, done ? "OFFEN" : "ERLEDIGT")}
                    className="mt-0.5"
                  />
                </td>
                <td className="border-b border-border px-3 py-2.5">
                  <Link
                    href={`/aufgaben/${t.id}`}
                    className={cn(
                      "block font-medium break-words hyphens-auto hover:text-accent",
                      done && "text-muted line-through",
                    )}
                  >
                    {t.title}
                  </Link>
                  {t.notes && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted">
                      {t.notes}
                    </p>
                  )}
                  {t.assigneeName && (
                    <div className="mt-1 xl:hidden">
                      <Assignee name={t.assigneeName} />
                    </div>
                  )}
                </td>
                <td className="border-b border-border px-3 py-2">
                  <select
                    value={t.status}
                    disabled={readOnly}
                    onChange={(e) => change(t.id, e.target.value as Status)}
                    aria-label={tr("Status von „{title}“", { title: t.title })}
                    className="select-field h-8 w-full min-w-28 appearance-none rounded-md border border-border bg-surface pr-7 pl-2 text-xs!"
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
                  {t.assigneeName ? (
                    <Assignee name={t.assigneeName} />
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
    </div>
  );
}
