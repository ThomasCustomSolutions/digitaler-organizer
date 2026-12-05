"use server";

import { getT } from "@/server/i18n";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission, type Actor } from "@/lib/session";
import { canDelete, canEdit, listVisibleTo } from "@/server/access";
import type { FormState } from "@/app/(auth)/actions";
import { documentIdsFromForm } from "@/server/event-links";
import { grantAttachmentAccess, listMembers } from "@/server/documents";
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

/** Wie lange gelöschte Listen wiederhergestellt werden können */
const TRASH_DAYS = 30;

type TrashData = {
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
    assigneeId: string | null;
    createdById: string;
    createdAt: string;
  }[];
};

/**
 * Löscht eine Liste. Vorher wird ein Schnappschuss im Papierkorb abgelegt,
 * damit sich das Löschen rückgängig machen lässt.
 */
export async function deleteList(listId: string) {
  const user = await requirePermission("aufgaben.anlegen");
  const list = await db.todoList.findFirst({
    where: { id: listId, ...canDelete(user, "aufgaben") },
    include: { shares: true, todos: true },
  });
  if (!list) redirect("/aufgaben");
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
      assigneeId: t.assigneeId,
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
    db.todoList.delete({ where: { id: listId } }),
  ]);
  await logActivity({
    actor: user,
    action: "geloescht",
    area: "aufgaben",
    title: `Liste „${list.name}“`,
    targetId: listId,
  });
  redirect(`/aufgaben?geloescht=${list.id}`);
}

/** Stellt eine gelöschte Liste mit allen Aufgaben und Freigaben wieder her. */
export async function restoreList(trashId: string) {
  const user = await requirePermission("aufgaben.anlegen");
  const trash = await db.todoListTrash.findFirst({
    where: user.role === "admin" ? { id: trashId } : { id: trashId, ownerId: user.id },
  });
  if (!trash) redirect("/aufgaben");
  const data = trash.data as unknown as TrashData;
  const userIds = new Set(
    (await db.user.findMany({ select: { id: true } })).map((u) => u.id),
  );
  const exists = await db.todoList.findUnique({ where: { id: trash.id }, select: { id: true } });
  const [restored] = await db.$transaction([
    db.todoList.create({
      data: {
        id: exists ? undefined : trash.id,
        name: data.list.name,
        color: data.list.color,
        ownerId: trash.ownerId,
        createdAt: new Date(data.list.createdAt),
        shares: { create: data.shares.filter((s) => userIds.has(s.userId)) },
        todos: {
          create: data.todos.map((t) => ({
            title: t.title,
            notes: t.notes,
            status: t.status,
            priority: t.priority,
            dueDate: t.dueDate ? new Date(t.dueDate) : null,
            completedAt: t.completedAt ? new Date(t.completedAt) : null,
            position: t.position,
            assigneeId: t.assigneeId && userIds.has(t.assigneeId) ? t.assigneeId : null,
            createdById: userIds.has(t.createdById) ? t.createdById : trash.ownerId,
            createdAt: new Date(t.createdAt),
          })),
        },
      },
    }),
    db.todoListTrash.delete({ where: { id: trash.id } }),
  ]);
  await logActivity({
    actor: user,
    action: "angelegt",
    area: "aufgaben",
    title: `Liste „${data.list.name}“ wiederhergestellt`,
    targetId: restored.id,
  });
  redirect(`/aufgaben?liste=${restored.id}`);
}

/** Alte Einträge im Papierkorb endgültig entfernen */
export async function purgeOldTrash() {
  await db.todoListTrash.deleteMany({
    where: { deletedAt: { lt: new Date(Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000) } },
  });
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

const createSchema = z.object({
  title: z.string().trim().min(1, "Bitte einen Titel eingeben.").max(200),
  notes: z.string().trim().max(5000).optional(),
  status: statusEnum,
  priority: priorityEnum,
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Fälligkeitsdatum wählen."),
  assigneeId: z.string().optional(),
});

/** Neue Aufgabe mit allen Details (Pflicht: Titel, Priorität, Fälligkeit). */
export async function createTodo(listId: string, _: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("aufgaben.anlegen");
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const d = parsed.data;
  if (!(await editableList(listId, user))) return { error: tr("Keine Berechtigung für diese Liste.") };
  let assigneeId: string | null = d.assigneeId || null;
  if (assigneeId && !(await db.todoList.findFirst({ where: { id: listId, ...listVisibleTo(assigneeId) } })))
    assigneeId = null;
  const todo = await db.todo.create({
    data: {
      title: d.title,
      notes: d.notes || null,
      status: d.status,
      priority: d.priority,
      dueDate: new Date(d.dueDate),
      assigneeId,
      listId,
      createdById: user.id,
      completedAt: d.status === "ERLEDIGT" ? new Date() : null,
    },
  });
  await logActivity({ actor: user, action: "angelegt", area: "aufgaben", title: todo.title, targetId: todo.id });
  revalidatePath("/aufgaben");
  revalidatePath("/");
  return { message: tr("Aufgabe angelegt.") };
}

/**
 * Board: Aufgabe in eine Spalte verschieben und die Reihenfolge der Spalte speichern.
 * orderedIds ist die neue Reihenfolge der Zielspalte (inklusive der verschobenen Aufgabe).
 */
export async function moveTodo(
  todoId: string,
  status: z.infer<typeof statusEnum>,
  orderedIds: string[],
) {
  const tr = await getT();
  const user = await requirePermission("aufgaben.anlegen");
  statusEnum.parse(status);
  z.array(z.string()).max(1000).parse(orderedIds);
  const todo = await db.todo.findFirst({
    where: { id: todoId, list: canEdit(user, "aufgaben") },
    select: { title: true, status: true, listId: true, completedAt: true },
  });
  if (!todo) return;
  const changed = todo.status !== status;
  await db.$transaction([
    db.todo.update({
      where: { id: todoId },
      data: changed
        ? { status, completedAt: status === "ERLEDIGT" ? (todo.completedAt ?? new Date()) : null }
        : {},
    }),
    ...orderedIds.map((id, i) =>
      db.todo.updateMany({ where: { id, listId: todo.listId }, data: { position: i + 1 } }),
    ),
  ]);
  if (changed) {
    const label = { OFFEN: tr("Offen"), IN_ARBEIT: tr("In Arbeit"), ERLEDIGT: tr("Erledigt") }[status];
    await logActivity({
      actor: user,
      action: "status",
      area: "aufgaben",
      title: `${todo.title} → ${label}`,
      targetId: todoId,
    });
  }
  revalidatePath("/aufgaben");
  revalidatePath("/");
}

export async function setTodoStatus(todoId: string, status: z.infer<typeof statusEnum>) {
  const tr = await getT();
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
  const label = { OFFEN: tr("Offen"), IN_ARBEIT: tr("In Arbeit"), ERLEDIGT: tr("Erledigt") }[status];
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
  const tr = await getT();
  const user = await requirePermission("aufgaben.anlegen");
  const parsed = todoSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const d = parsed.data;

  const todo = await db.todo.findFirst({ where: { id: todoId, list: canEdit(user, "aufgaben") } });
  if (!todo) return { error: tr("Keine Berechtigung.") };
  if (d.listId !== todo.listId && !(await editableList(d.listId, user)))
    return { error: tr("Keine Berechtigung für diese Liste.") };

  // Zuständige Person muss Zugriff auf die Liste haben
  let assigneeId: string | null = d.assigneeId || null;
  if (assigneeId) {
    const ok = await db.todoList.findFirst({ where: { id: d.listId, ...listVisibleTo(assigneeId) } });
    if (!ok) assigneeId = null;
  }

  const documents = formData.has("hasDocuments")
    ? await documentIdsFromForm(user, formData, { todos: { some: { id: todoId } } })
    : null;

  await db.todo.update({
    where: { id: todoId },
    data: {
      ...(documents && { documents: { set: documents } }),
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
  if (documents) await grantAttachmentAccess(user, documents.map((x) => x.id), await listMembers(d.listId));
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
