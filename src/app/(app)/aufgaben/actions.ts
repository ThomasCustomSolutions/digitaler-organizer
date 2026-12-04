"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission, type Actor } from "@/lib/session";
import { canDelete, canEdit, listVisibleTo } from "@/server/access";
import type { FormState } from "@/app/(auth)/actions";
import { logActivity } from "@/server/activity";

const statusEnum = z.enum(["OFFEN", "IN_ARBEIT", "ERLEDIGT"]);
const priorityEnum = z.enum(["NIEDRIG", "MITTEL", "HOCH"]);

async function editableList(listId: string, user: Actor) {
  return db.todoList.findFirst({ where: { id: listId, ...canEdit(user, "aufgaben") }, select: { id: true } });
}

export async function createList(formData: FormData) {
  const user = await requirePermission("aufgaben.anlegen");
  const name = z.string().trim().min(1).max(80).parse(formData.get("name"));
  const list = await db.todoList.create({ data: { name, ownerId: user.id } });
  await logActivity({ actor: user, action: "angelegt", area: "aufgaben", title: `Liste „${name}“`, targetId: list.id });
  redirect(`/aufgaben?liste=${list.id}`);
}

export async function renameList(listId: string, formData: FormData) {
  const user = await requirePermission("aufgaben.anlegen");
  const name = z.string().trim().min(1).max(80).parse(formData.get("name"));
  const res = await db.todoList.updateMany({ where: { id: listId, ...canDelete(user, "aufgaben") }, data: { name } });
  if (res.count)
    await logActivity({
      actor: user,
      action: "geaendert",
      area: "aufgaben",
      title: `Liste „${name}“`,
      targetId: listId,
    });
  revalidatePath("/aufgaben");
}

export async function deleteList(listId: string) {
  const user = await requirePermission("aufgaben.anlegen");
  const list = await db.todoList.findFirst({ where: { id: listId, ...canDelete(user, "aufgaben") } });
  if (list) {
    await db.todoList.delete({ where: { id: listId } });
    await logActivity({
      actor: user,
      action: "geloescht",
      area: "aufgaben",
      title: `Liste „${list.name}“`,
      targetId: listId,
    });
  }
  redirect("/aufgaben");
}

export async function quickAddTodo(listId: string, formData: FormData) {
  const user = await requirePermission("aufgaben.anlegen");
  const title = z.string().trim().min(1).max(200).safeParse(formData.get("title"));
  if (!title.success) return;
  if (!(await editableList(listId, user))) return;
  const todo = await db.todo.create({ data: { title: title.data, listId, createdById: user.id } });
  await logActivity({ actor: user, action: "angelegt", area: "aufgaben", title: todo.title, targetId: todo.id });
  revalidatePath("/aufgaben");
}

export async function setTodoStatus(todoId: string, status: z.infer<typeof statusEnum>) {
  const user = await requirePermission("aufgaben.anlegen");
  statusEnum.parse(status);
  const todo = await db.todo.findFirst({
    where: { id: todoId, list: canEdit(user, "aufgaben") },
    select: { title: true },
  });
  if (!todo) return;
  await db.todo.update({
    where: { id: todoId },
    data: { status, completedAt: status === "ERLEDIGT" ? new Date() : null },
  });
  const label = { OFFEN: "Offen", IN_ARBEIT: "In Arbeit", ERLEDIGT: "Erledigt" }[status];
  await logActivity({
    actor: user,
    action: "status",
    area: "aufgaben",
    title: `${todo.title} → ${label}`,
    targetId: todoId,
  });
  revalidatePath("/aufgaben");
  revalidatePath("/");
}

const todoSchema = z.object({
  title: z.string().trim().min(1, "Bitte einen Titel eingeben.").max(200),
  notes: z.string().trim().max(5000).optional(),
  status: statusEnum,
  priority: priorityEnum,
  dueDate: z.string().optional(),
  assigneeId: z.string().optional(),
  listId: z.string().min(1),
});

export async function updateTodo(todoId: string, _: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("aufgaben.anlegen");
  const parsed = todoSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const todo = await db.todo.findFirst({ where: { id: todoId, list: canEdit(user, "aufgaben") } });
  if (!todo) return { error: "Keine Berechtigung." };
  if (d.listId !== todo.listId && !(await editableList(d.listId, user)))
    return { error: "Keine Berechtigung für diese Liste." };

  // Zuständige Person muss Zugriff auf die Liste haben
  let assigneeId: string | null = d.assigneeId || null;
  if (assigneeId) {
    const ok = await db.todoList.findFirst({ where: { id: d.listId, ...listVisibleTo(assigneeId) } });
    if (!ok) assigneeId = null;
  }

  await db.todo.update({
    where: { id: todoId },
    data: {
      title: d.title,
      notes: d.notes || null,
      status: d.status,
      priority: d.priority,
      dueDate: d.dueDate ? new Date(d.dueDate) : null,
      assigneeId,
      listId: d.listId,
      completedAt: d.status === "ERLEDIGT" ? (todo.completedAt ?? new Date()) : null,
    },
  });
  await logActivity({ actor: user, action: "geaendert", area: "aufgaben", title: d.title, targetId: todoId });
  revalidatePath("/aufgaben");
  redirect(`/aufgaben?liste=${d.listId}`);
}

export async function deleteTodo(todoId: string) {
  const user = await requirePermission("aufgaben.anlegen");
  const todo = await db.todo.findFirst({ where: { id: todoId, list: canEdit(user, "aufgaben") } });
  if (todo) {
    await db.todo.delete({ where: { id: todoId } });
    await logActivity({ actor: user, action: "geloescht", area: "aufgaben", title: todo.title, targetId: todoId });
  }
  redirect(`/aufgaben${todo ? `?liste=${todo.listId}` : ""}`);
}
