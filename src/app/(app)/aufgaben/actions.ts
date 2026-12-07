"use server";

import { getT } from "@/server/i18n";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { todoBackFrom } from "@/lib/back";
import { z } from "zod";
import { priorityEnum, statusEnum, todoSchema } from "@/server/validation";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { requirePermission, type Actor } from "@/lib/session";
import { canDelete, canEdit } from "@/server/access";
import { assigneeIdsFromForm, resolveAssignees, setAssignees } from "@/server/todo-assignees";
import type { FormState } from "@/app/(auth)/actions";
import { documentIdsFromForm } from "@/server/event-links";
import { grantAttachmentAccess, listMembers } from "@/server/documents";
import { logActivity } from "@/server/activity";
import { moveListToTrash, type TrashData } from "@/server/todo-trash";
import { findListDuplicate, findTodoDuplicate, freeListName } from "@/server/duplicates";
import type { Tr } from "@/lib/i18n";
import { isDefaultOrder, parseTodoColumns } from "@/lib/todo-columns";

/** Fehlertext, wenn es den Aufgabentitel in der Liste schon gibt (sonst null). */
async function todoDuplicateError(tr: Tr, listId: string, title: string, exceptId?: string) {
  const dup = await findTodoDuplicate(listId, title, exceptId);
  if (!dup) return null;
  return dup.status === "ERLEDIGT"
    ? tr("In dieser Liste gibt es schon die erledigte Aufgabe „{title}“. Setze sie wieder auf offen, statt sie doppelt anzulegen.", { title: dup.title })
    : tr("In dieser Liste gibt es schon die Aufgabe „{title}“.", { title: dup.title });
}

/** Fehlertext, wenn ich schon eine eigene Liste mit dem Namen habe (sonst null). */
async function listDuplicateError(tr: Tr, ownerId: string, name: string, exceptId?: string) {
  const dup = await findListDuplicate(ownerId, name, exceptId);
  return dup ? tr("Du hast schon eine Liste „{name}“.", { name: dup.name }) : null;
}

async function editableList(listId: string, user: Actor) {
  return db.todoList.findFirst({ where: { id: listId, ...canEdit(user, "aufgaben") }, select: { id: true } });
}

export async function createList(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("aufgaben.anlegen");
  const parsed = z.string().trim().min(1, "Bitte einen Namen eingeben.").max(80).safeParse(formData.get("name"));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const name = parsed.data;
  const dup = await listDuplicateError(tr, user.id, name);
  if (dup) return { error: dup };
  const list = await db.todoList.create({ data: { name, ownerId: user.id } });
  await logActivity({ actor: user, action: "angelegt", area: "aufgaben", title: `Liste „${name}“`, targetId: list.id });
  redirect(`/aufgaben?liste=${list.id}`);
}

/** Liste umbenennen (Besitzer bzw. „Alle verwalten“). Doppelte Namen beim selben Besitzer werden abgelehnt. */
export async function renameList(listId: string, _: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("aufgaben.anlegen");
  const parsed = z.string().trim().min(1, "Bitte einen Namen eingeben.").max(80).safeParse(formData.get("name"));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const name = parsed.data;
  const list = await db.todoList.findFirst({
    where: { id: listId, ...canDelete(user, "aufgaben") },
    select: { ownerId: true, name: true },
  });
  if (!list) return { error: tr("Keine Berechtigung.") };
  if (list.name === name) return { message: "ok" };
  const dup = await findListDuplicate(list.ownerId, name, listId);
  if (dup)
    return {
      error:
        list.ownerId === user.id
          ? tr("Du hast schon eine Liste „{name}“.", { name: dup.name })
          : tr("Es gibt schon eine Liste „{name}“ mit demselben Besitzer.", { name: dup.name }),
    };
  await db.todoList.update({ where: { id: listId }, data: { name } });
  await logActivity({
    actor: user,
    action: "geaendert",
    area: "aufgaben",
    title: `Liste „${list.name}“ → „${name}“`,
    targetId: listId,
  });
  revalidatePath("/aufgaben");
  revalidatePath("/");
  return { message: "ok" };
}

/** Wie lange gelöschte Listen wiederhergestellt werden können */
const TRASH_DAYS = 30;


/**
 * Löscht eine Liste. Vorher wird ein Schnappschuss im Papierkorb abgelegt,
 * damit sich das Löschen rückgängig machen lässt.
 */
export async function deleteList(listId: string) {
  const user = await requirePermission("aufgaben.anlegen");
  const list = await db.todoList.findFirst({
    where: { id: listId, ...canDelete(user, "aufgaben") },
    include: { shares: true, todos: { include: { assignees: true } } },
  });
  if (!list) redirect("/aufgaben");
  await moveListToTrash(list);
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
  // Gibt es inzwischen wieder eine Liste mit dem Namen, bekommt die alte einen Zusatz „(2)“
  const name = await freeListName(trash.ownerId, data.list.name);
  const [restored] = await db.$transaction([
    db.todoList.create({
      data: {
        id: exists ? undefined : trash.id,
        name,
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
            assignees: {
              create: (t.assigneeIds ?? (t.assigneeId ? [t.assigneeId] : []))
                .filter((id) => userIds.has(id))
                .map((userId) => ({ userId })),
            },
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
    title: `Liste „${name}“ wiederhergestellt`,
    targetId: restored.id,
  });
  redirect(`/aufgaben?liste=${restored.id}`);
}

/** Entfernt eine gelöschte Liste endgültig aus dem Papierkorb (kein Wiederherstellen mehr). */
export async function purgeTrashedList(trashId: string) {
  const user = await requirePermission("aufgaben.anlegen");
  const trash = await db.todoListTrash.findFirst({
    where: user.role === "admin" ? { id: trashId } : { id: trashId, ownerId: user.id },
    select: { id: true, name: true },
  });
  if (!trash) redirect("/aufgaben");
  await db.todoListTrash.delete({ where: { id: trash.id } });
  await logActivity({
    actor: user,
    action: "geloescht",
    area: "aufgaben",
    title: `Liste „${trash.name}“ endgültig gelöscht`,
    targetId: trash.id,
  });
  redirect("/aufgaben");
}

/** Alte Einträge im Papierkorb endgültig entfernen */
export async function purgeOldTrash() {
  await db.todoListTrash.deleteMany({
    where: { deletedAt: { lt: new Date(Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000) } },
  });
}

const createSchema = z.object({
  title: z.string().trim().min(1, "Bitte einen Titel eingeben.").max(200),
  notes: z.string().trim().max(5000).optional(),
  status: statusEnum,
  priority: priorityEnum,
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Fälligkeitsdatum wählen."),
});

/** Hinweis nach dem Speichern, wenn Zuständige automatisch Zugriff auf die Liste bekommen haben (oder nicht). */
function assignNote(tr: Tr, r: { granted: string[]; skipped: string[] }) {
  if (r.skipped.length)
    return tr("Nicht zugewiesen (kein Zugriff auf die Liste und du darfst nicht freigeben): {names}", { names: r.skipped.join(", ") });
  if (r.granted.length) return tr("Die Liste wurde für {names} freigegeben.", { names: r.granted.join(", ") });
  return "";
}

/**
 * Neue Aufgabe mit allen Details (Pflicht: Titel, Priorität, Fälligkeit).
 * fixedListId = null: die Liste kommt aus dem Formular (Gesamtübersicht „Alle Listen“).
 */
export async function createTodo(fixedListId: string | null, _: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("aufgaben.anlegen");
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const d = parsed.data;
  const listId = fixedListId ?? String(formData.get("listId") ?? "");
  if (!listId) return { error: tr("Bitte eine Liste wählen.") };
  if (!(await editableList(listId, user))) return { error: tr("Keine Berechtigung für diese Liste.") };
  const dup = await todoDuplicateError(tr, listId, d.title);
  if (dup) return { error: dup };
  const assigned = await resolveAssignees(user, listId, assigneeIdsFromForm(formData));
  const todo = await db.todo.create({
    data: {
      title: d.title,
      notes: d.notes || null,
      status: d.status,
      priority: d.priority,
      dueDate: new Date(d.dueDate),
      assignees: { create: assigned.ids.map((userId) => ({ userId })) },
      listId,
      createdById: user.id,
      completedAt: d.status === "ERLEDIGT" ? new Date() : null,
    },
  });
  await logActivity({ actor: user, action: "angelegt", area: "aufgaben", title: todo.title, targetId: todo.id });
  revalidatePath("/aufgaben");
  revalidatePath("/");
  return { message: [tr("Aufgabe angelegt."), assignNote(tr, assigned)].filter(Boolean).join(" ") };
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
  const dup = await todoDuplicateError(tr, d.listId, d.title, todoId);
  if (dup) return { error: dup };

  // Zuständige ohne Zugriff auf die Liste bekommen automatisch eine Freigabe
  const assigned = await resolveAssignees(user, d.listId, assigneeIdsFromForm(formData));
  if (assigned.skipped.length) return { error: assignNote(tr, assigned) };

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
      assignees: setAssignees(assigned.ids),
      listId: d.listId,
      completedAt: d.status === "ERLEDIGT" ? (todo.completedAt ?? new Date()) : null,
    },
  });
  if (documents) await grantAttachmentAccess(user, documents.map((x) => x.id), await listMembers(d.listId));
  await logActivity({ actor: user, action: "geaendert", area: "aufgaben", title: d.title, targetId: todoId });
  revalidatePath("/aufgaben");
  revalidatePath("/");
  // Zurück in die Ansicht, aus der die Aufgabe geöffnet wurde (Liste, Ansicht, Filter).
  // Wurde die Aufgabe in eine andere Liste verschoben, geht es zur neuen Liste.
  const back = todoBackFrom(formData.get("zurueck"));
  redirect(
    back && d.listId !== todo.listId
      ? back.replace(`liste=${todo.listId}`, `liste=${d.listId}`)
      : (back ?? `/aufgaben?liste=${d.listId}`),
  );
}

export async function deleteTodo(todoId: string, back?: string | null) {
  const user = await requirePermission("aufgaben.anlegen");
  const todo = await db.todo.findFirst({ where: { id: todoId, list: canEdit(user, "aufgaben") } });
  if (todo) {
    await db.todo.delete({ where: { id: todoId } });
    await logActivity({ actor: user, action: "geloescht", area: "aufgaben", title: todo.title, targetId: todoId });
  }
  redirect(todoBackFrom(back) ?? `/aufgaben${todo ? `?liste=${todo.listId}` : ""}`);
}

/**
 * Spalten der Aufgabentabelle für den angemeldeten Nutzer speichern: Breiten und Reihenfolge.
 * null = alles auf Standard zurücksetzen.
 */
export async function saveTodoColumns(prefs: { widths?: Record<string, number>; order?: string[] } | null) {
  const user = await requirePermission("aufgaben.sehen");
  const clean = parseTodoColumns(prefs ?? {});
  const hasWidths = Object.keys(clean.widths).length > 0;
  const hasOrder = !isDefaultOrder(clean.order);
  await db.user.update({
    where: { id: user.id },
    data: {
      todoColumns:
        hasWidths || hasOrder
          ? { widths: clean.widths, ...(hasOrder ? { order: clean.order } : {}) }
          : Prisma.DbNull,
    },
  });
}
