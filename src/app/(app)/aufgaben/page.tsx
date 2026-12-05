import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import {
  CheckSquare,
  Columns3,
  List,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Undo2,
  Users,
} from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSee, canShare, permissionOf } from "@/server/access";
import { listOtherUsers } from "@/server/users";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  cn,
} from "@/components/ui";
import { ShareDialog } from "@/components/share-dialog";
import { dateOnly, fmt, relativeDay, toDateInput } from "@/lib/format";
import { Avatar } from "@/components/user-menu";
import { createList, deleteList, purgeOldTrash, restoreList } from "./actions";
import type { TodoView } from "./todo-item";
import { KanbanBoard } from "./kanban-board";
import { TodoTable } from "./todo-table";
import { NewTodo } from "./new-todo-dialog";

export const metadata = { title: "Aufgaben" };

const priorityOrder = { HOCH: 0, MITTEL: 1, NIEDRIG: 2 } as const;
const DAY = 24 * 60 * 60 * 1000;

const FILTERS = {
  alle: "Alle",
  offen: "Nicht erledigt",
  heute: "Nur heute",
  woche: "Nächste 7 Tage",
  ueberfaellig: "Überfällig",
  mir: "Mir zugewiesen",
  hoch: "Hohe Priorität",
} as const;
type FilterKey = keyof typeof FILTERS;

export default async function TodosPage({
  searchParams,
}: PageProps<"/aufgaben">) {
  const user = await requirePermission("aufgaben.sehen");
  const { liste, ansicht, filter: rawFilter, geloescht } = await searchParams;
  const board = ansicht === "board";
  const filter: FilterKey =
    typeof rawFilter === "string" && rawFilter in FILTERS
      ? (rawFilter as FilterKey)
      : "alle";
  await purgeOldTrash();

  let lists = await db.todoList.findMany({
    where: canSee(user, "aufgaben"),
    include: {
      shares: { include: { user: { select: { name: true } } } },
      owner: { select: { name: true } },
      _count: { select: { todos: { where: { status: { not: "ERLEDIGT" } } } } },
    },
    orderBy: { createdAt: "asc" },
  });

  // Beim ersten Besuch eine eigene Standardliste anlegen
  const canCreate = can(user, "aufgaben.anlegen");
  if (canCreate && !lists.some((l) => l.ownerId === user.id)) {
    await db.todoList.create({
      data: { name: "Meine Aufgaben", ownerId: user.id },
    });
    lists = await db.todoList.findMany({
      where: canSee(user, "aufgaben"),
      include: {
        shares: { include: { user: { select: { name: true } } } },
        owner: { select: { name: true } },
        _count: {
          select: { todos: { where: { status: { not: "ERLEDIGT" } } } },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  // Eigene Listen zuerst, geteilte danach
  lists.sort(
    (a, b) => Number(a.ownerId !== user.id) - Number(b.ownerId !== user.id),
  );
  const current = lists.find((l) => l.id === liste) ?? lists[0];
  if (!current) {
    return (
      <>
        <PageHeader title="Aufgaben" />
        <EmptyState
          title="Keine Listen"
          text="Es wurden noch keine Aufgabenlisten für dich freigegeben."
        />
      </>
    );
  }
  const permission = permissionOf(current, user, "aufgaben");
  const share = canShare(current, user, "aufgaben");
  const readOnly = permission === "read";

  const todos = await db.todo.findMany({
    where: { listId: current.id },
    include: { assignee: { select: { name: true } } },
    orderBy: [
      { position: "asc" },
      { dueDate: { sort: "asc", nulls: "last" } },
      { createdAt: "asc" },
    ],
  });
  // Board-Reihenfolge: gespeicherte Position, sonst Priorität (stabil sortiert)
  todos.sort(
    (a, b) =>
      a.position - b.position ||
      priorityOrder[a.priority] - priorityOrder[b.priority],
  );

  const today = dateOnly(new Date()).getTime();
  const views: (TodoView & { assigneeId: string | null })[] = todos.map((t) => {
    const due = t.dueDate?.getTime();
    return {
      id: t.id,
      title: t.title,
      notes: t.notes ? t.notes.slice(0, 200) : null,
      status: t.status,
      priority: t.priority,
      due: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
      dueLabel: t.dueDate ? relativeDay(t.dueDate) : null,
      dueDate: t.dueDate
        ? t.dueDate.toISOString().slice(0, 10).split("-").reverse().join(".")
        : null,
      overdue: due !== undefined && due < today,
      dueToday: due === today,
      assigneeName: t.assignee?.name ?? null,
      assigneeId: t.assigneeId,
      createdAt: t.createdAt.toISOString(),
    };
  });

  const matches: Record<FilterKey, (v: (typeof views)[number]) => boolean> = {
    alle: () => true,
    offen: (v) => v.status !== "ERLEDIGT",
    heute: (v) => v.dueToday,
    woche: (v) =>
      !!v.due &&
      v.status !== "ERLEDIGT" &&
      new Date(v.due).getTime() < today + 7 * DAY,
    ueberfaellig: (v) => v.overdue && v.status !== "ERLEDIGT",
    mir: (v) => v.assigneeId === user.id,
    hoch: (v) => v.priority === "HOCH",
  };
  const shown = views.filter(matches[filter]);
  const filterHref = (f: FilterKey) =>
    `/aufgaben?liste=${current.id}${board ? "&ansicht=board" : ""}${f === "alle" ? "" : `&filter=${f}`}`;
  const viewHref = (b: boolean) =>
    `/aufgaben?liste=${current.id}${b ? "&ansicht=board" : ""}${filter === "alle" ? "" : `&filter=${filter}`}`;

  // Papierkorb: eigene gelöschte Listen (Admins sehen alle)
  const trash = await db.todoListTrash.findMany({
    where: user.role === "admin" ? {} : { ownerId: user.id },
    select: { id: true, name: true, deletedAt: true },
    orderBy: { deletedAt: "desc" },
    take: 10,
  });
  const justDeleted =
    typeof geloescht === "string"
      ? trash.find((t) => t.id === geloescht)
      : undefined;

  // Mögliche Zuständige für neue Aufgaben: Eigentümer und alle mit Freigabe
  const people = [
    { id: current.ownerId, name: current.owner.name },
    ...current.shares.map((s) => ({ id: s.userId, name: s.user.name })),
  ].sort((a, b) => a.name.localeCompare(b.name, "de"));

  const otherUsers = share ? await listOtherUsers(current.ownerId) : [];

  const sharedNames = current.shares.map((s) => s.user.name);
  const doneCount = views.filter((v) => v.status === "ERLEDIGT").length;

  return (
    <>
      <PageHeader
        title="Aufgaben"
        description="Deine To-do-Listen mit Status und Fälligkeit."
      />

      {justDeleted && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning bg-warning-soft px-4 py-3 text-sm"
        >
          <span>
            Liste „<strong>{justDeleted.name}</strong>“ wurde gelöscht.
          </span>
          <form action={restoreList.bind(null, justDeleted.id)}>
            <Button size="sm" variant="secondary">
              <Undo2 className="size-4" /> Rückgängig
            </Button>
          </form>
        </div>
      )}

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
                    <span
                      title={`Geteilt mit ${l.shares.map((s) => s.user.name).join(", ")}`}
                    >
                      <Users className="size-4 shrink-0" aria-label="Geteilt" />
                    </span>
                  ) : l.ownerId !== user.id ? (
                    // Nicht geteilt, aber über das Recht „Alle verwalten“ sichtbar
                    <span title="Nicht geteilt, sichtbar durch dein Recht „Alle verwalten“">
                      <ShieldCheck
                        className="size-4 shrink-0"
                        aria-label="Sichtbar durch Recht „Alle verwalten“"
                      />
                    </span>
                  ) : null}
                  {l.name}
                  {l.ownerId !== user.id && (
                    <span className="font-normal text-muted">
                      · {l.owner.name.split(" ")[0]}
                    </span>
                  )}
                </span>
                <span className="text-xs text-muted">{l._count.todos}</span>
              </Link>
            ))}
          </nav>
          {canCreate && (
            <form action={createList} className="flex gap-2">
              <Input
                name="name"
                placeholder="Neue Liste"
                required
                maxLength={80}
              />
              <Button
                variant="secondary"
                aria-label="Liste anlegen"
                className="px-3"
              >
                <Plus className="size-4" />
              </Button>
            </form>
          )}
          {trash.length > 0 && (
            <details className="rounded-lg border border-border bg-surface px-3 py-2 text-sm">
              <summary className="cursor-pointer text-muted">
                <Trash2 className="mr-1 inline size-4" /> Gelöschte Listen (
                {trash.length})
              </summary>
              <ul className="mt-2 flex flex-col gap-1.5">
                {trash.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="min-w-0 truncate">
                      {t.name}
                      <span className="block text-xs text-muted">
                        gelöscht {fmt(t.deletedAt, "d. MMM, HH:mm")}
                      </span>
                    </span>
                    <form action={restoreList.bind(null, t.id)}>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`„${t.name}“ wiederherstellen`}
                        title="Wiederherstellen"
                      >
                        <RotateCcw className="size-4" />
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">
                Werden nach 30 Tagen endgültig entfernt.
              </p>
            </details>
          )}
        </div>

        {/* Aufgaben der Liste */}
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{current.name}</h2>
                {current.ownerId !== user.id && (
                  <Badge>
                    von {current.owner.name} ·{" "}
                    {permission === "read" ? "nur lesen" : "kann bearbeiten"}
                  </Badge>
                )}
              </div>
              {sharedNames.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span>Geteilt mit:</span>
                  {current.shares.map((s) => (
                    <span
                      key={s.userId}
                      className="inline-flex items-center gap-1.5"
                    >
                      <Avatar
                        name={s.user.name}
                        className="size-5 text-[9px]"
                      />
                      <span className="text-text">{s.user.name}</span>
                      <span>({s.canEdit ? "bearbeiten" : "lesen"})</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <div
                className="flex rounded-lg border border-border bg-surface p-0.5"
                role="group"
                aria-label="Ansicht"
              >
                <Link
                  href={viewHref(false)}
                  aria-current={!board ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-1 rounded-md px-2 py-1 text-sm",
                    !board
                      ? "bg-accent-soft text-accent"
                      : "text-muted hover:text-text",
                  )}
                >
                  <List className="size-4" /> Tabelle
                </Link>
                <Link
                  href={viewHref(true)}
                  aria-current={board ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-1 rounded-md px-2 py-1 text-sm",
                    board
                      ? "bg-accent-soft text-accent"
                      : "text-muted hover:text-text",
                  )}
                >
                  <Columns3 className="size-4" /> Board
                </Link>
              </div>
              {share && (
                <ShareDialog
                  type="todoList"
                  id={current.id}
                  path="/aufgaben"
                  users={otherUsers}
                  shares={current.shares}
                  ownerName={current.owner.name}
                />
              )}
              {permission === "owner" &&
                (current.ownerId !== user.id ||
                  lists.filter((l) => l.ownerId === user.id).length > 1) && (
                  <form action={deleteList.bind(null, current.id)}>
                    <ConfirmButton
                      confirm={`Die ganze Liste „${current.name}“ mit ${views.length} ${
                        views.length === 1 ? "Aufgabe" : "Aufgaben"
                      } löschen?\n\nDu kannst das danach unter „Gelöschte Listen“ 30 Tage lang rückgängig machen.`}
                      variant="ghost"
                      size="sm"
                      className="text-danger hover:bg-danger-soft"
                      title="Ganze Liste löschen"
                    >
                      <Trash2 className="size-4" />
                      <span className="hidden sm:inline">Liste löschen</span>
                      <span className="sr-only sm:hidden">Liste löschen</span>
                    </ConfirmButton>
                  </form>
                )}
            </div>
          </div>

          {!readOnly && (
            <NewTodo
              listId={current.id}
              people={people}
              today={toDateInput(new Date())}
            />
          )}

          <nav
            aria-label="Filter"
            className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
          >
            {(Object.keys(FILTERS) as FilterKey[]).map((f) => {
              const count = views.filter(matches[f]).length;
              const active = f === filter;
              return (
                <Link
                  key={f}
                  href={filterHref(f)}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm",
                    active
                      ? "border-accent bg-accent-soft font-medium text-accent"
                      : "border-border bg-surface text-muted hover:text-text",
                  )}
                >
                  {FILTERS[f]}
                  <span className="text-xs opacity-75">{count}</span>
                </Link>
              );
            })}
          </nav>

          {views.length === 0 ? (
            <Card>
              <EmptyState
                icon={<CheckSquare className="size-8" />}
                title="Keine Aufgaben"
                text="Lege oben deine erste Aufgabe an."
              />
            </Card>
          ) : shown.length === 0 ? (
            <Card>
              <EmptyState
                icon={<CheckSquare className="size-8" />}
                title="Nichts gefunden"
                text={`Keine Aufgaben für den Filter „${FILTERS[filter]}“.`}
              />
            </Card>
          ) : board ? (
            <KanbanBoard todos={shown} readOnly={readOnly} />
          ) : (
            <>
              <TodoTable todos={shown} readOnly={readOnly} />
              <p className="mt-2 text-xs text-muted">
                {shown.length} von {views.length} Aufgaben · {doneCount}{" "}
                erledigt · Spaltenkopf anklicken zum Sortieren
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
