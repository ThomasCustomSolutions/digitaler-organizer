"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { GripVertical } from "lucide-react";
import { moveTodo } from "./actions";
import { Badge, cn } from "@/components/ui";
import { priorityLabel, priorityTone, statusLabel } from "@/lib/todo-labels";
import {
  Assignees,
  DoneToggle,
  DueDate,
  OverdueMark,
  type Status,
  type TodoView,
} from "./todo-item";

const COLUMNS: Status[] = ["OFFEN", "IN_ARBEIT", "ERLEDIGT"];

type Drag = {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  width: number;
  over: Status | null;
  /** Einfügeposition in der Zielspalte (ohne die gezogene Karte) */
  index: number;
};

/**
 * Kanban-Ansicht: Karten per Maus oder Finger am Griff zwischen den Spalten
 * und innerhalb einer Spalte verschieben. Zeigerereignisse statt HTML-Drag-and-drop,
 * damit es auch auf dem Handy funktioniert. Tastatur: Pfeile links/rechts wechseln
 * die Spalte, hoch/runter ändern die Reihenfolge.
 */
export function KanbanBoard({
  todos,
  readOnly,
  linkQuery = "",
}: {
  todos: TodoView[];
  readOnly: boolean;
  /** Anhang an Links zur Aufgabe, z. B. "?zurueck=alle" */
  linkQuery?: string;
}) {
  const tr = useT();
  const [items, setItems] = useState(todos);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [, start] = useTransition();
  const dragRef = useRef<Drag | null>(null);

  // Neue Daten vom Server übernehmen (z. B. nach Hinzufügen einer Aufgabe)
  const [source, setSource] = useState(todos);
  if (source !== todos) {
    setSource(todos);
    setItems(todos);
  }

  function dropTarget(
    x: number,
    y: number,
    draggedId: string,
  ): { over: Status | null; index: number } {
    const col = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>("[data-status]");
    const over = (col?.dataset.status as Status | undefined) ?? null;
    if (!col || !over) return { over: null, index: 0 };
    const cards = [...col.querySelectorAll<HTMLElement>("[data-card]")].filter(
      (c) => c.dataset.card !== draggedId,
    );
    const index = cards.filter((c) => {
      const r = c.getBoundingClientRect();
      return r.top + r.height / 2 < y;
    }).length;
    return { over, index };
  }

  /** Karte in Spalte `status` an Position `index` setzen und speichern */
  function place(id: string, status: Status, index: number) {
    const item = items.find((t) => t.id === id);
    if (!item) return;
    const column = items.filter((t) => t.status === status && t.id !== id);
    const i = Math.max(0, Math.min(index, column.length));
    const unchanged =
      item.status === status &&
      items.filter((t) => t.status === status).findIndex((t) => t.id === id) ===
        i;
    if (unchanged) return;
    const moved = { ...item, status };
    const newColumn = [...column.slice(0, i), moved, ...column.slice(i)];
    setItems((prev) => [
      ...prev.filter((t) => t.status !== status && t.id !== id),
      ...newColumn,
    ]);
    start(async () => {
      await moveTodo(
        id,
        status,
        newColumn.map((t) => t.id),
      );
    });
  }

  function onPointerDown(e: React.PointerEvent, id: string) {
    if (readOnly || items.find((t) => t.id === id)?.readOnly || e.button !== 0) return;
    const card = (e.currentTarget as HTMLElement).closest("li")!;
    const r = card.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    const d: Drag = {
      id,
      x: e.clientX,
      y: e.clientY,
      dx: e.clientX - r.left,
      dy: e.clientY - r.top,
      width: r.width,
      over: null,
      index: 0,
    };
    dragRef.current = d;
    setDrag(d);
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    const next = {
      ...d,
      x: e.clientX,
      y: e.clientY,
      ...dropTarget(e.clientX, e.clientY, d.id),
    };
    dragRef.current = next;
    setDrag(next);
  }
  function onPointerUp(e: React.PointerEvent) {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d) return;
    const { over, index } = dropTarget(e.clientX, e.clientY, d.id);
    if (over) place(d.id, over, index);
  }

  const dragged = drag ? items.find((t) => t.id === drag.id) : null;
  const marker = (
    <li aria-hidden className="h-1 shrink-0 rounded-full bg-accent" />
  );

  return (
    <div className="relative -mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      <div className="grid min-w-[660px] grid-cols-3 gap-3">
        {COLUMNS.map((s) => {
          const col = items.filter((t) => t.status === s);
          const showMarker = drag?.over === s;
          const rest = col.filter((t) => t.id !== drag?.id);
          return (
            <section
              key={s}
              data-status={s}
              className={cn(
                "flex min-h-40 flex-col rounded-xl border border-border bg-surface-2/60 p-2 transition",
                showMarker && "border-accent bg-accent-soft",
              )}
            >
              <h3 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold">
                {tr(statusLabel[s])}
                <span className="rounded-full bg-surface px-2 text-xs font-normal text-muted">
                  {col.length}
                </span>
              </h3>
              <ul className="flex flex-1 flex-col gap-2">
                {col.map((t) => {
                  const restIndex = rest.findIndex((r) => r.id === t.id);
                  return (
                    <Slot
                      key={t.id}
                      before={
                        showMarker && restIndex === drag!.index ? marker : null
                      }
                    >
                      <Card
                        todo={t}
                        readOnly={readOnly || !!t.readOnly}
                        linkQuery={linkQuery}
                        ghost={drag?.id === t.id}
                        onPointerDown={(e) => onPointerDown(e, t.id)}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onToggle={() =>
                          place(
                            t.id,
                            t.status === "ERLEDIGT" ? "OFFEN" : "ERLEDIGT",
                            0,
                          )
                        }
                        onKey={(key) => {
                          const ci = COLUMNS.indexOf(t.status);
                          const ri = col.findIndex((c) => c.id === t.id);
                          if (key === "ArrowLeft" && ci > 0)
                            place(t.id, COLUMNS[ci - 1], 0);
                          if (key === "ArrowRight" && ci < COLUMNS.length - 1)
                            place(t.id, COLUMNS[ci + 1], 0);
                          if (key === "ArrowUp" && ri > 0)
                            place(t.id, t.status, ri - 1);
                          if (key === "ArrowDown" && ri < col.length - 1)
                            place(t.id, t.status, ri + 1);
                          // Fokus auf dem Griff halten
                          requestAnimationFrame(() =>
                            document
                              .querySelector<HTMLElement>(
                                `[data-card="${t.id}"] [data-grip]`,
                              )
                              ?.focus(),
                          );
                        }}
                      />
                    </Slot>
                  );
                })}
                {showMarker &&
                  drag!.index >= rest.length &&
                  rest.length > 0 &&
                  marker}
                {col.length === 0 && (
                  <li className="grid flex-1 place-items-center rounded-lg border border-dashed border-border p-3 text-xs text-muted">
                    {readOnly ? tr("Leer") : tr("Hierher ziehen")}
                  </li>
                )}
              </ul>
            </section>
          );
        })}
      </div>
      {drag && dragged && (
        <div
          className="pointer-events-none fixed z-50 rotate-2 opacity-90 shadow-xl"
          style={{
            left: drag.x - drag.dx,
            top: drag.y - drag.dy,
            width: drag.width,
          }}
        >
          <ul>
            <Card todo={dragged} readOnly />
          </ul>
        </div>
      )}
    </div>
  );
}

function Slot({
  before,
  children,
}: {
  before: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      {before}
      {children}
    </>
  );
}

function Card({
  todo,
  readOnly,
  linkQuery = "",
  ghost,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onToggle,
  onKey,
}: {
  todo: TodoView;
  readOnly: boolean;
  linkQuery?: string;
  ghost?: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
  onPointerMove?: (e: React.PointerEvent) => void;
  onPointerUp?: (e: React.PointerEvent) => void;
  onToggle?: () => void;
  onKey?: (key: string) => void;
}) {
  const tr = useT();
  const done = todo.status === "ERLEDIGT";
  const late = todo.overdue && !done;
  return (
    <li
      data-card={todo.id}
      data-overdue={late || undefined}
      className={cn(
        "flex items-start gap-2 rounded-lg border border-border bg-surface p-2.5",
        done && "border-l-4 border-l-success",
        late && "border-l-4 border-l-danger",
        ghost && "opacity-30",
      )}
    >
      {!readOnly && (
        <button
          type="button"
          data-grip
          aria-label={tr("„{title}“ verschieben (Pfeiltasten: links/rechts Spalte, hoch/runter Reihenfolge)", { title: todo.title })}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={(e) => {
            if (
              ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                e.key,
              )
            ) {
              e.preventDefault();
              onKey?.(e.key);
            }
          }}
          className="-ml-1 cursor-grab touch-none rounded p-0.5 text-muted hover:bg-surface-2 active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          {late && <OverdueMark className="mt-0.5 -mr-1" />}
          <Link prefetch={false}
            href={`/aufgaben/${todo.id}${linkQuery}`}
            className={cn(
              "block flex-1 text-sm font-medium break-words hyphens-auto hover:text-accent",
              done && "text-muted line-through",
            )}
          >
            {todo.title}
          </Link>
          <DoneToggle
            done={done}
            disabled={readOnly || !onToggle}
            onToggle={() => onToggle?.()}
          />
        </div>
        {todo.notes && (
          <p className="mt-1 line-clamp-2 text-xs text-muted">{todo.notes}</p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {todo.dueLabel && <DueDate todo={todo} done={done} />}
          <Badge tone={priorityTone[todo.priority]}>
            {tr(priorityLabel[todo.priority])}
          </Badge>
        </div>
        {(todo.assignees.length > 0 || todo.listName) && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <Assignees names={todo.assignees} />
            {todo.listName && <span className="text-xs text-muted">{todo.listName}</span>}
          </div>
        )}
      </div>
    </li>
  );
}
