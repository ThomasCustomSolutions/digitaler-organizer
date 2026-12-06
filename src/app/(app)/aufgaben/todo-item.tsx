"use client";

import { useT } from "@/components/i18n-provider";
import { CalendarClock, Check, TriangleAlert } from "lucide-react";
import { cn } from "@/components/ui";
import { Avatar } from "@/components/user-menu";
import { priorityLabel, statusLabel } from "@/lib/todo-labels";

export type Status = keyof typeof statusLabel;
export type Priority = keyof typeof priorityLabel;

export type TodoView = {
  id: string;
  title: string;
  notes: string | null;
  status: Status;
  priority: Priority;
  /** yyyy-MM-dd oder null */
  due: string | null;
  /** „Heute“, „Morgen“, „Fr, 12. Dez.“ */
  dueLabel: string | null;
  /** 12.12.2026 */
  dueDate: string | null;
  overdue: boolean;
  dueToday: boolean;
  /** Namen der Zuständigen (leer = niemand) */
  assignees: string[];
  createdAt: string;
  /** Gesamtübersicht: Liste der Aufgabe */
  listId?: string;
  listName?: string;
  /** Gesamtübersicht: nur Leserecht für diese Aufgabe */
  readOnly?: boolean;
};

/** Kleines rotes Warnsymbol vor dem Titel überfälliger Aufgaben (mit Text für Screenreader). */
export function OverdueMark({ className }: { className?: string }) {
  const tr = useT();
  return (
    <span title={tr("Überfällig")} className={cn("inline-flex shrink-0 text-danger", className)}>
      <TriangleAlert className="size-4" aria-hidden />
      <span className="sr-only">{tr("Überfällig:")}</span>
    </span>
  );
}

/** Gut lesbares Fälligkeitsdatum: relativ und als Datum, überfällig rot, heute hervorgehoben */
export function DueDate({
  todo,
  done,
  className,
}: {
  todo: TodoView;
  done: boolean;
  className?: string;
}) {
  const tr = useT();
  if (!todo.dueLabel)
    return <span className={cn("text-sm text-muted", className)}>–</span>;
  const tone = done
    ? "text-muted"
    : todo.overdue
      ? "bg-danger-soft text-danger"
      : todo.dueToday
        ? "bg-warning-soft text-warning"
        : "bg-surface-2 text-text";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-sm font-medium",
        tone,
        className,
      )}
      title={todo.overdue && !done ? tr("Überfällig") : undefined}
    >
      <CalendarClock className="size-4 shrink-0" />
      <span>{todo.dueLabel}</span>
      {todo.dueDate && !/\d/.test(todo.dueLabel) && (
        <span className="font-normal opacity-75">{todo.dueDate}</span>
      )}
      {todo.overdue && !done && <span className="sr-only">{tr("(überfällig)")}</span>}
    </span>
  );
}

/** Abhaken-Kästchen: grün mit Haken, wenn erledigt */
export function DoneToggle({
  done,
  disabled,
  onToggle,
  className,
}: {
  done: boolean;
  disabled?: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const tr = useT();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      aria-label={done ? tr("Als offen markieren") : tr("Als erledigt markieren")}
      aria-pressed={done}
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-md border-2 transition disabled:cursor-default",
        done
          ? "border-success bg-success text-white"
          : "border-border hover:border-success",
        className,
      )}
    >
      {done && <Check className="size-3.5" strokeWidth={3} />}
    </button>
  );
}

/** Zuständige: überlappende Avatare plus Namen (gekürzt, ganzer Text im Tooltip) */
export function Assignees({ names, className }: { names: string[]; className?: string }) {
  if (names.length === 0) return null;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-sm text-muted", className)} title={names.join(", ")}>
      <span className="flex shrink-0 -space-x-1.5">
        {names.slice(0, 3).map((n) => (
          <Avatar key={n} name={n} className="size-5 text-[10px] ring-2 ring-surface" />
        ))}
      </span>
      <span className="truncate">{names.length === 1 ? names[0] : names.join(", ")}</span>
    </span>
  );
}
