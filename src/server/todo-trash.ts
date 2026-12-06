import "server-only";
import { db } from "@/lib/db";
import type { TodoList, TodoListShare, Todo, TodoAssignee } from "@/generated/prisma/client";

export type TrashData = {
  list: { id: string; name: string; color: string; createdAt: string };
  shares: { userId: string; canEdit: boolean }[];
  todos: {
    id: string;
    title: string;
    notes: string | null;
    status: "OFFEN" | "IN_ARBEIT" | "ERLEDIGT";
    priority: "NIEDRIG" | "MITTEL" | "HOCH";
    dueDate: string | null;
    completedAt: string | null;
    position: number;
    /** Alte Schnappschüsse (vor Mehrfach-Zuweisung) */
    assigneeId?: string | null;
    assigneeIds?: string[];
    createdById: string;
    createdAt: string;
  }[];
};

/** Legt einen Schnappschuss der Liste im Papierkorb ab und löscht sie (Rückgängig über die App möglich). */
export async function moveListToTrash(list: TodoList & { shares: TodoListShare[]; todos: (Todo & { assignees: TodoAssignee[] })[] }) {
  const data: TrashData = {
    list: { id: list.id, name: list.name, color: list.color, createdAt: list.createdAt.toISOString() },
    shares: list.shares.map((s) => ({ userId: s.userId, canEdit: s.canEdit })),
    todos: list.todos.map((t) => ({
      id: t.id,
      title: t.title,
      notes: t.notes,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate?.toISOString() ?? null,
      completedAt: t.completedAt?.toISOString() ?? null,
      position: t.position,
      assigneeIds: t.assignees.map((a) => a.userId),
      createdById: t.createdById,
      createdAt: t.createdAt.toISOString(),
    })),
  };
  await db.$transaction([
    db.todoListTrash.upsert({
      where: { id: list.id },
      create: { id: list.id, ownerId: list.ownerId, name: list.name, data },
      update: { name: list.name, data, deletedAt: new Date() },
    }),
    db.todoList.delete({ where: { id: list.id } }),
  ]);
}
