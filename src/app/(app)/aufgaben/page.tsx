import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { isBefore, startOfToday } from "date-fns";
import { CheckSquare, Columns3, List, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSee, canShare, permissionOf } from "@/server/access";
import { listOtherUsers } from "@/server/users";
import { Badge, Button, Card, EmptyState, Input, PageHeader, cn } from "@/components/ui";
import { ShareDialog } from "@/components/share-dialog";
import { relativeDay } from "@/lib/format";
import { statusLabel } from "@/lib/todo-labels";
import { createList, deleteList, quickAddTodo } from "./actions";
import { TodoItem, type TodoView } from "./todo-item";
import { KanbanBoard } from "./kanban-board";

export const metadata = { title: "Aufgaben" };

const priorityOrder = { HOCH: 0, MITTEL: 1, NIEDRIG: 2 } as const;

export default async function TodosPage({ searchParams }: PageProps<"/aufgaben">) {
  const user = await requirePermission("aufgaben.sehen");
  const { liste, ansicht } = await searchParams;
  const board = ansicht === "board";

  let lists = await db.todoList.findMany({
    where: canSee(user, "aufgaben"),
    include: {
      shares: true,
      owner: { select: { name: true } },
      _count: { select: { todos: { where: { status: { not: "ERLEDIGT" } } } } },
    },
    orderBy: { createdAt: "asc" },
  });

  // Beim ersten Besuch eine eigene Standardliste anlegen
  const canCreate = can(user, "aufgaben.anlegen");
  if (canCreate && !lists.some((l) => l.ownerId === user.id)) {
    await db.todoList.create({ data: { name: "Meine Aufgaben", ownerId: user.id } });
    lists = await db.todoList.findMany({
      where: canSee(user, "aufgaben"),
      include: {
        shares: true,
        owner: { select: { name: true } },
        _count: { select: { todos: { where: { status: { not: "ERLEDIGT" } } } } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  // Eigene Listen zuerst, geteilte danach
  lists.sort((a, b) => Number(a.ownerId !== user.id) - Number(b.ownerId !== user.id));
  const current = lists.find((l) => l.id === liste) ?? lists[0];
  if (!current) {
    return (
      <>
        <PageHeader title="Aufgaben" />
        <EmptyState title="Keine Listen" text="Es wurden noch keine Aufgabenlisten für dich freigegeben." />
      </>
    );
  }
  const permission = permissionOf(current, user, "aufgaben");
  const share = canShare(current, user, "aufgaben");
  const readOnly = permission === "read";

  const todos = await db.todo.findMany({
    where: { listId: current.id },
    include: { assignee: { select: { name: true } } },
    orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });
  todos.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

  const today = startOfToday();
  const views: TodoView[] = todos.map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    dueLabel: t.dueDate ? relativeDay(t.dueDate) : null,
    overdue: !!t.dueDate && isBefore(t.dueDate, today),
    assigneeName: t.assignee?.name ?? null,
  }));

  const otherUsers = share ? await listOtherUsers(current.ownerId) : [];

  return (
    <>
      <PageHeader title="Aufgaben" description="Deine To-do-Listen mit Status und Fälligkeit." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Listen */}
        <div className="flex flex-col gap-3">
          <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:px-0">
            {lists.map((l) => (
              <Link
                key={l.id}
                href={`/aufgaben?liste=${l.id}${board ? "&ansicht=board" : ""}`}
                className={cn(
                  "flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                  l.id === current.id
                    ? "bg-accent-soft text-accent"
                    : "bg-surface text-text hover:bg-surface-2 lg:bg-transparent",
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  {l.shares.length > 0 ? (
                    <span title="Geteilt">
                      <Users className="size-4 shrink-0" aria-label="Geteilt" />
                    </span>
                  ) : l.ownerId !== user.id ? (
                    // Nicht geteilt, aber über das Recht „Alle verwalten“ sichtbar
                    <span title="Nicht geteilt, sichtbar durch dein Recht „Alle verwalten“">
                      <ShieldCheck className="size-4 shrink-0" aria-label="Sichtbar durch Recht „Alle verwalten“" />
                    </span>
                  ) : null}
                  {l.name}
                  {l.ownerId !== user.id && (
                    <span className="font-normal text-muted">· {l.owner.name.split(" ")[0]}</span>
                  )}
                </span>
                <span className="text-xs text-muted">{l._count.todos}</span>
              </Link>
            ))}
          </nav>
          {canCreate && (
            <form action={createList} className="flex gap-2">
              <Input name="name" placeholder="Neue Liste" required maxLength={80} />
              <Button variant="secondary" aria-label="Liste anlegen" className="px-3">
                <Plus className="size-4" />
              </Button>
            </form>
          )}
        </div>

        {/* Aufgaben der Liste */}
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">{current.name}</h2>
              {current.ownerId !== user.id && (
                <Badge>
                  von {current.owner.name} · {permission === "read" ? "nur lesen" : "kann bearbeiten"}
                </Badge>
              )}
            </div>
            <div className="flex gap-2">
              <div className="flex rounded-lg border border-border bg-surface p-0.5" role="group" aria-label="Ansicht">
                <Link
                  href={`/aufgaben?liste=${current.id}`}
                  aria-current={!board ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-1 rounded-md px-2 py-1 text-sm",
                    !board ? "bg-accent-soft text-accent" : "text-muted hover:text-text",
                  )}
                >
                  <List className="size-4" /> Liste
                </Link>
                <Link
                  href={`/aufgaben?liste=${current.id}&ansicht=board`}
                  aria-current={board ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-1 rounded-md px-2 py-1 text-sm",
                    board ? "bg-accent-soft text-accent" : "text-muted hover:text-text",
                  )}
                >
                  <Columns3 className="size-4" /> Board
                </Link>
              </div>
              {(share || permission === "owner") && (
                <>
                  {share && (
                    <ShareDialog
                      type="todoList"
                      id={current.id}
                      path="/aufgaben"
                      users={otherUsers}
                      shares={current.shares}
                    />
                  )}
                  {permission === "owner" &&
                    (current.ownerId !== user.id || lists.filter((l) => l.ownerId === user.id).length > 1) && (
                      <form action={deleteList.bind(null, current.id)}>
                        <ConfirmButton
                          confirm="Diese Liste mit allen Aufgaben löschen?"
                          variant="danger"
                          size="sm"
                          aria-label="Liste löschen"
                        >
                          <Trash2 className="size-4" />
                        </ConfirmButton>
                      </form>
                    )}
                </>
              )}
            </div>
          </div>

          {!readOnly && (
            <form action={quickAddTodo.bind(null, current.id)} className="mb-5 flex gap-2">
              <Input name="title" placeholder="Neue Aufgabe hinzufügen …" required maxLength={200} autoComplete="off" />
              <Button aria-label="Aufgabe hinzufügen">
                <Plus className="size-4" />
                <span className="hidden sm:inline">Hinzufügen</span>
              </Button>
            </form>
          )}

          {views.length === 0 ? (
            <Card>
              <EmptyState
                icon={<CheckSquare className="size-8" />}
                title="Keine Aufgaben"
                text="Lege oben deine erste Aufgabe an."
              />
            </Card>
          ) : board ? (
            <KanbanBoard todos={views} readOnly={readOnly} />
          ) : (
            <div className="grid gap-5 2xl:grid-cols-3">
              {(["OFFEN", "IN_ARBEIT", "ERLEDIGT"] as const).map((s) => {
                const items = views.filter((v) => v.status === s);
                return (
                  <section key={s}>
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted">
                      {statusLabel[s]} <span className="font-normal">{items.length}</span>
                    </h3>
                    <ul className="flex flex-col gap-2">
                      {items.map((t) => (
                        <TodoItem key={t.id} todo={t} readOnly={readOnly} />
                      ))}
                      {items.length === 0 && (
                        <li className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted">
                          Leer
                        </li>
                      )}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
