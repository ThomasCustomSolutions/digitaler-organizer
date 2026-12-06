import { getT } from "@/server/i18n";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { todoDocumentLinks } from "@/server/event-links";
import { canEdit, canSee, permissionOf } from "@/server/access";
import { PageHeader } from "@/components/ui";
import { toDateInput } from "@/lib/format";
import { deleteTodo } from "../actions";
import { TodoForm } from "./todo-form";
import { DetailShell } from "@/components/detail-shell";
import { todoBackFrom } from "@/lib/back";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Aufgabe") };
}

export default async function TodoPage({ params, searchParams }: PageProps<"/aufgaben/[id]">) {
  const tr = await getT();
  const user = await requirePermission("aufgaben.sehen");
  const { id } = await params;
  // Rücksprung genau in die Ansicht, aus der die Aufgabe geöffnet wurde (Liste, Ansicht, Filter).
  // Ältere Links mit ?zurueck=alle führen zur Gesamtübersicht.
  const rawBack = (await searchParams).zurueck;
  const back = rawBack === "alle" ? "/aufgaben?liste=alle" : todoBackFrom(rawBack);

  const todo = await db.todo.findFirst({
    where: { id, list: canSee(user, "aufgaben") },
    include: { list: { include: { shares: true, owner: { select: { id: true, name: true } } } }, assignees: true },
  });
  if (!todo) notFound();

  const readOnly = permissionOf(todo.list, user, "aufgaben") === "read";
  const lists = await db.todoList.findMany({
    where: canEdit(user, "aufgaben"),
    select: { id: true, name: true },
    orderBy: { createdAt: "asc" },
  });
  if (!lists.some((l) => l.id === todo.listId)) lists.push({ id: todo.listId, name: todo.list.name });

  // Mögliche Zuständige: alle aktiven Nutzer (wer die Liste nicht sieht, bekommt beim Speichern Zugriff)
  const assigned = todo.assignees.map((a) => a.userId);
  const people = (
    await db.user.findMany({
      where: readOnly ? { id: { in: assigned } } : { OR: [{ banned: false }, { id: { in: assigned } }] },
      select: { id: true, name: true },
    })
  ).sort((a, b) => a.name.localeCompare(b.name, "de"));
  const members = [todo.list.ownerId, ...todo.list.shares.map((s) => s.userId)];
  const backHref = back ?? `/aufgaben?liste=${todo.listId}`;

  const documents = await todoDocumentLinks(user, todo.id);

  return (
    <DetailShell backHref={backHref} className="max-w-2xl">
      <PageHeader
        title={tr("Aufgabe bearbeiten")}
        description={readOnly ? tr("Du hast nur Leserechte für diese Liste.") : undefined}
        action={
          !readOnly && (
            <form action={deleteTodo.bind(null, todo.id, back)}>
              <ConfirmButton confirm={tr("Diese Aufgabe löschen?")} variant="danger" size="sm">
                <Trash2 className="size-4" /> {tr("Löschen")}</ConfirmButton>
            </form>
          )
        }
      />
      <TodoForm
        readOnly={readOnly}
        lists={lists}
        people={people}
        members={members}
        canGrant={can(user, "teilen")}
        backHref={backHref}
        back={back}
        documents={documents && (!readOnly || documents.selected.length || documents.locked.length) ? documents : null}
        canUploadDocument={can(user, "dokumente.anlegen")}
        todo={{
          id: todo.id,
          title: todo.title,
          notes: todo.notes ?? "",
          status: todo.status,
          priority: todo.priority,
          dueDate: toDateInput(todo.dueDate),
          assigneeIds: assigned,
          listId: todo.listId,
        }}
      />
    </DetailShell>
  );
}
