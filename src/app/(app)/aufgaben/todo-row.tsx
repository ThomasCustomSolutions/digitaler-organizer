"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { CalendarClock, Check } from "lucide-react";
import { setTodoStatus } from "./actions";
import { OverdueMark } from "./todo-item";
import { Badge, cn } from "@/components/ui";
import { priorityLabel, priorityTone, statusLabel } from "@/lib/todo-labels";

type Status = keyof typeof statusLabel;

export type TodoRowView = {
  id: string;
  title: string;
  status: Status;
  priority: keyof typeof priorityLabel;
  dueLabel: string | null;
  overdue: boolean;
  assigneeName: string | null;
};

export function TodoRow({
  todo,
  readOnly,
}: {
  todo: TodoRowView;
  readOnly: boolean;
}) {
  const tr = useT();
  const [status, setOptimistic] = useOptimistic(todo.status);
  const [, start] = useTransition();
  const done = status === "ERLEDIGT";

  function change(next: Status) {
    start(async () => {
      setOptimistic(next);
      await setTodoStatus(todo.id, next);
    });
  }

  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-lg border border-border bg-surface p-3",
        todo.overdue && !done && "border-l-4 border-l-danger",
      )}
    >
      <button
        type="button"
        disabled={readOnly}
        onClick={() => change(done ? "OFFEN" : "ERLEDIGT")}
        aria-label={done ? tr("Als offen markieren") : tr("Als erledigt markieren")}
        className={cn(
          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border-2 transition",
          done
            ? "border-success bg-success text-white"
            : "border-border hover:border-accent",
        )}
      >
        {done && <Check className="size-3.5" strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1.5">
          {todo.overdue && !done && <OverdueMark className="mt-0.5" />}
          <Link prefetch={false}
            href={`/aufgaben/${todo.id}`}
            className={cn(
              "block min-w-0 font-medium hyphens-auto break-words hover:text-accent",
              done && "text-muted line-through",
            )}
          >
            {todo.title}
          </Link>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
          {todo.priority !== "MITTEL" && (
            <Badge tone={priorityTone[todo.priority]}>
              {tr(priorityLabel[todo.priority])}
            </Badge>
          )}
          {todo.dueLabel && (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-sm font-medium",
                todo.overdue && !done ? "text-danger" : "text-muted",
              )}
            >
              <CalendarClock className="size-3.5" />
              {todo.dueLabel}
            </span>
          )}
          {todo.assigneeName && (
            <span className="text-muted">· {todo.assigneeName}</span>
          )}
        </div>
      </div>
      <select
        value={status}
        disabled={readOnly}
        onChange={(e) => change(e.target.value as Status)}
        aria-label={tr("Status")}
        className="h-8 rounded-md border border-border bg-surface px-1.5 text-xs! text-muted"
      >
        {Object.entries(statusLabel).map(([k, v]) => (
          <option key={k} value={k}>
            {tr(v)}
          </option>
        ))}
      </select>
    </li>
  );
}
