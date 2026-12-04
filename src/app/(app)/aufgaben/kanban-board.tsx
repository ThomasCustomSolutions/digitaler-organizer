"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { CalendarClock, GripVertical } from "lucide-react";
import { setTodoStatus } from "./actions";
import { Badge, cn } from "@/components/ui";
import { priorityLabel, priorityTone, statusLabel } from "@/lib/todo-labels";
import type { TodoView } from "./todo-item";

type Status = TodoView["status"];
const COLUMNS: Status[] = ["OFFEN", "IN_ARBEIT", "ERLEDIGT"];

type Drag = { id: string; x: number; y: number; dx: number; dy: number; width: number; over: Status | null };

/**
 * Kanban-Ansicht: Karten per Maus oder Finger am Griff zwischen den Spalten ziehen.
 * Zeigerereignisse statt HTML-Drag-and-drop, damit es auch auf dem Handy funktioniert.
 */
export function KanbanBoard({ todos, readOnly }: { todos: TodoView[]; readOnly: boolean }) {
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

  function columnAt(x: number, y: number): Status | null {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-status]");
    return (el?.dataset.status as Status | undefined) ?? null;
  }

  function move(id: string, status: Status) {
    const item = items.find((t) => t.id === id);
    if (!item || item.status === status) return;
    setItems((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    start(async () => {
      await setTodoStatus(id, status);
    });
  }

  function onPointerDown(e: React.PointerEvent, id: string) {
    if (readOnly || e.button !== 0) return;
    const card = (e.currentTarget as HTMLElement).closest("li")!;
    const r = card.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    const d = {
      id,
      x: e.clientX,
      y: e.clientY,
      dx: e.clientX - r.left,
      dy: e.clientY - r.top,
      width: r.width,
      over: null,
    };
    dragRef.current = d;
    setDrag(d);
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    const next = { ...d, x: e.clientX, y: e.clientY, over: columnAt(e.clientX, e.clientY) };
    dragRef.current = next;
    setDrag(next);
  }
  function onPointerUp(e: React.PointerEvent) {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d) return;
    const target = columnAt(e.clientX, e.clientY);
    if (target) move(d.id, target);
  }

  const dragged = drag ? items.find((t) => t.id === drag.id) : null;

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
      <div className="grid min-w-[600px] grid-cols-3 gap-3">
        {COLUMNS.map((s) => {
          const col = items.filter((t) => t.status === s);
          return (
            <section
              key={s}
              data-status={s}
              className={cn(
                "flex min-h-40 flex-col rounded-xl border border-border bg-surface-2/60 p-2 transition",
                drag?.over === s && "border-accent bg-accent-soft",
              )}
            >
              <h3 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold">
                {statusLabel[s]}
                <span className="rounded-full bg-surface px-2 text-xs font-normal text-muted">{col.length}</span>
              </h3>
              <ul className="flex flex-1 flex-col gap-2">
                {col.map((t) => (
                  <Card
                    key={t.id}
                    todo={t}
                    readOnly={readOnly}
                    ghost={drag?.id === t.id}
                    onPointerDown={(e) => onPointerDown(e, t.id)}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onMoveKey={(dir) => {
                      const i = COLUMNS.indexOf(t.status) + dir;
                      if (i >= 0 && i < COLUMNS.length) move(t.id, COLUMNS[i]);
                    }}
                  />
                ))}
                {col.length === 0 && (
                  <li className="grid flex-1 place-items-center rounded-lg border border-dashed border-border p-3 text-xs text-muted">
                    {readOnly ? "Leer" : "Hierher ziehen"}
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
          style={{ left: drag.x - drag.dx, top: drag.y - drag.dy, width: drag.width }}
        >
          <ul>
            <Card todo={dragged} readOnly />
          </ul>
        </div>
      )}
    </div>
  );
}

function Card({
  todo,
  readOnly,
  ghost,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onMoveKey,
}: {
  todo: TodoView;
  readOnly: boolean;
  ghost?: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
  onPointerMove?: (e: React.PointerEvent) => void;
  onPointerUp?: (e: React.PointerEvent) => void;
  onMoveKey?: (dir: -1 | 1) => void;
}) {
  const done = todo.status === "ERLEDIGT";
  return (
    <li
      className={cn("flex items-start gap-1.5 rounded-lg border border-border bg-surface p-2.5", ghost && "opacity-30")}
    >
      {!readOnly && (
        <button
          type="button"
          aria-label={`„${todo.title}“ verschieben (Pfeiltasten links/rechts)`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") onMoveKey?.(-1);
            if (e.key === "ArrowRight") onMoveKey?.(1);
          }}
          className="-ml-1 cursor-grab touch-none rounded p-0.5 text-muted hover:bg-surface-2 active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <Link
          href={`/aufgaben/${todo.id}`}
          className={cn("block text-sm font-medium break-words hover:text-accent", done && "text-muted line-through")}
        >
          {todo.title}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
          {todo.priority !== "MITTEL" && (
            <Badge tone={priorityTone[todo.priority]}>{priorityLabel[todo.priority]}</Badge>
          )}
          {todo.dueLabel && (
            <span
              className={cn("inline-flex items-center gap-1", todo.overdue && !done ? "text-danger" : "text-muted")}
            >
              <CalendarClock className="size-3.5" />
              {todo.dueLabel}
            </span>
          )}
          {todo.assigneeName && <span className="text-muted">· {todo.assigneeName}</span>}
        </div>
      </div>
    </li>
  );
}
