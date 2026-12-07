import { firstNameOf } from "@/lib/person";
import { getT } from "@/server/i18n";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { CheckSquare, Columns3, Layers, List, Plus, RotateCcw, ShieldCheck, Trash2, TriangleAlert, Undo2, User, Users, X } from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSee, canShare, permissionOf } from "@/server/access";
import { listOtherUsers } from "@/server/users";
import { Badge, Button, Card, EmptyState, PageHeader, cn } from "@/components/ui";
import { ShareDialog } from "@/components/share-dialog";
import { dateOnly, toDateInput } from "@/lib/format";
import { Avatar } from "@/components/user-menu";
import { deleteList, purgeOldTrash, purgeTrashedList, restoreList } from "./actions";
import type { TodoView } from "./todo-item";
import { KanbanBoard } from "./kanban-board";
import { TodoTable } from "./todo-table";
import { NewTodo } from "./new-todo-dialog";
import { NewListForm } from "./new-list-form";
import { ListTitle } from "./list-title";
import { TriggerButton } from "@/components/trigger-button";
import { cookies } from "next/headers";
import { ListPanelLayout, ListPanelToggle, RememberTodoView } from "./list-panel";
import { TODO_FILTER_COOKIE, TODO_LIST_COOKIE } from "@/lib/todo-prefs";
import { assigneeInclude, assigneeNames } from "@/server/todo-assignees";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Aufgaben") };
}

const priorityOrder = { HOCH: 0, MITTEL: 1, NIEDRIG: 2 } as const;
const DAY = 24 * 60 * 60 * 1000;

/** Filterknöpfe: kurzer Name, Erklärung im Tooltip */
const FILTERS = {
  alle: { label: "Alle", hint: "Alle Aufgaben" },
  offen: { label: "Offen", hint: "Noch nicht erledigt (offen oder in Arbeit)" },
  arbeit: { label: "In Arbeit", hint: "Gerade in Bearbeitung" },
  heute: { label: "Heute", hint: "Heute fällig" },
  woche: { label: "7 Tage", hint: "In den nächsten 7 Tagen fällig, nicht erledigt" },
  ueberfaellig: { label: "Überfällig", hint: "Fälligkeit verpasst, nicht erledigt" },
  mir: { label: "Meine", hint: "Mir zugewiesen" },
  niemand: { label: "Nicht zugewiesen", hint: "Niemandem zugewiesen" },
  hoch: { label: "Hoch", hint: "Hohe Priorität" },
} as const;
type FilterKey = keyof typeof FILTERS;
/** Gesamtübersicht über alle sichtbaren Listen (Adresse ?liste=alle) */
const ALL = "alle";

export default async function TodosPage({
  searchParams,
}: PageProps<"/aufgaben">) {
  const tr = await getT();
  const user = await requirePermission("aufgaben.sehen");
  const params = await searchParams;
  const { ansicht, geloescht, neu } = params;
  // „Nur meine“ (von der Übersicht „Nur ich“): mir zugewiesen oder frei in meinen/geteilten Listen
  const onlyMine = params.fuer === "mich";
  const mineParam = onlyMine ? "&fuer=mich" : "";
  // Ohne Liste/Filter in der Adresse (z. B. über das Menü) gelten die zuletzt gewählten
  const jar = await cookies();
  const liste = params.liste ?? jar.get(TODO_LIST_COOKIE)?.value;
  const rawFilter = params.filter ?? jar.get(TODO_FILTER_COOKIE)?.value;
  // Ohne Angabe in der Adresse gilt die zuletzt gewählte Ansicht des Nutzers
  const prefs = await db.user.findUnique({
    where: { id: user.id },
    select: { todoView: true, todoColumns: true },
  });
  const board =
    ansicht === "board" || ansicht === "liste"
      ? ansicht === "board"
      : prefs?.todoView === "board";
  const wantedView = board ? "board" : "liste";
  if ((ansicht === "board" || ansicht === "liste") && prefs?.todoView !== wantedView) {
    await db.user.update({ where: { id: user.id }, data: { todoView: wantedView } });
  }
  const filter: FilterKey =
    typeof rawFilter === "string" && rawFilter in FILTERS
      ? (rawFilter as FilterKey)
      : "alle";
  await purgeOldTrash();

  let lists = await db.todoList.findMany({
    where: canSee(user, "aufgaben"),
    include: {
      shares: { include: { user: { select: { name: true } } } },
      owner: { select: { name: true, firstName: true } },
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
        owner: { select: { name: true, firstName: true } },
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
  const allView = liste === ALL && lists.length > 0;
  const current = allView ? null : (lists.find((l) => l.id === liste) ?? lists[0]);
  if (!current && !allView) {
    return (
      <>
        <PageHeader title={tr("Aufgaben")} />
        <EmptyState
          title={tr("Keine Listen")}
          text={tr("Es wurden noch keine Aufgabenlisten für dich freigegeben.")}
        />
      </>
    );
  }
  // Überfällige, nicht erledigte Aufgaben je Liste (für die Markierung in der Listenauswahl)
  const overdueByList = new Map(
    (
      await db.todo.groupBy({
        by: ["listId"],
        where: {
          listId: { in: lists.map((l) => l.id) },
          status: { not: "ERLEDIGT" },
          dueDate: { lt: dateOnly(new Date()) },
        },
        _count: { _all: true },
      })
    ).map((g) => [g.listId, g._count._all]),
  );

  const permission = current ? permissionOf(current, user, "aufgaben") : "read";
  const share = current ? canShare(current, user, "aufgaben") : false;
  const listById = new Map(lists.map((l) => [l.id, l]));
  const editable = lists.filter((l) => permissionOf(l, user, "aufgaben") !== "read");
  const readOnly = current ? permission === "read" : editable.length === 0;

  const todos = await db.todo.findMany({
    where: current ? { listId: current.id } : { listId: { in: lists.map((l) => l.id) } },
    include: assigneeInclude,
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
  const allViews: (TodoView & { assigneeIds: string[] })[] = todos.map((t) => {
    const due = t.dueDate?.getTime();
    const list = listById.get(t.listId)!;
    return {
      id: t.id,
      title: t.title,
      notes: t.notes ? t.notes.slice(0, 200) : null,
      status: t.status,
      priority: t.priority,
      due: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
      dueLabel: t.dueDate ? tr.relativeDay(t.dueDate) : null,
      dueDate: t.dueDate
        ? t.dueDate.toISOString().slice(0, 10).split("-").reverse().join(".")
        : null,
      overdue: due !== undefined && due < today,
      dueToday: due === today,
      assignees: assigneeNames(t),
      assigneeIds: t.assignees.map((a) => a.userId),
      createdAt: t.createdAt.toISOString(),
      ...(allView && {
        listId: t.listId,
        listName: list.ownerId === user.id ? list.name : `${list.name} · ${firstNameOf(list.owner)}`,
        readOnly: permissionOf(list, user, "aufgaben") === "read",
      }),
    };
  });

  // „Nur meine“: gleiche Regel wie „Meine Aufgaben“ auf der Übersicht (myOpenTodos)
  const listOfTodo = new Map(todos.map((t) => [t.id, t.listId]));
  const isMine = (v: (typeof allViews)[number]) => {
    if (v.assigneeIds.length) return v.assigneeIds.includes(user.id);
    const list = listById.get(listOfTodo.get(v.id)!)!;
    return list.ownerId === user.id || list.shares.some((s) => s.userId === user.id);
  };
  const views = onlyMine ? allViews.filter(isMine) : allViews;

  const matches: Record<FilterKey, (v: (typeof views)[number]) => boolean> = {
    alle: () => true,
    offen: (v) => v.status !== "ERLEDIGT",
    arbeit: (v) => v.status === "IN_ARBEIT",
    heute: (v) => v.dueToday,
    woche: (v) =>
      !!v.due &&
      v.status !== "ERLEDIGT" &&
      new Date(v.due).getTime() < today + 7 * DAY,
    ueberfaellig: (v) => v.overdue && v.status !== "ERLEDIGT",
    mir: (v) => v.assigneeIds.includes(user.id),
    niemand: (v) => v.assigneeIds.length === 0,
    hoch: (v) => v.priority === "HOCH",
  };
  const shown = views.filter(matches[filter]);
  const listParam = current ? current.id : ALL;
  const filterHref = (f: FilterKey) =>
    `/aufgaben?liste=${listParam}${board ? "&ansicht=board" : ""}&filter=${f}${mineParam}`;
  const viewHref = (b: boolean) =>
    `/aufgaben?liste=${listParam}&ansicht=${b ? "board" : "liste"}&filter=${filter}${mineParam}`;
  // Rücksprung aus den Aufgabendetails: genau diese Ansicht (Liste, Tabelle/Board, Filter)
  const linkQuery = `?zurueck=${encodeURIComponent(
    `/aufgaben?liste=${listParam}&ansicht=${board ? "board" : "liste"}&filter=${filter}${mineParam}`,
  )}`;
  // Filter bleibt beim Wechsel der Liste erhalten (z. B. „Überfällig“ von der Übersicht aus)
  const listHref = (id: string) =>
    `/aufgaben?liste=${id}${board ? "&ansicht=board" : ""}&filter=${filter}${mineParam}`;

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

  // Mögliche Zuständige: alle aktiven Nutzer. Wer die Liste nicht sieht, bekommt beim Zuweisen eine Freigabe.
  const people = readOnly
    ? []
    : (await db.user.findMany({ where: { banned: false }, select: { id: true, name: true } })).sort((a, b) =>
        a.name.localeCompare(b.name, "de"),
      );
  const listOptions = editable.map((l) => ({
    id: l.id,
    name: l.ownerId === user.id ? l.name : `${l.name} · ${firstNameOf(l.owner)}`,
    members: [l.ownerId, ...l.shares.map((s) => s.userId)],
  }));

  const otherUsers = current && share ? await listOtherUsers(current.ownerId) : [];

  const sharedNames = current ? current.shares.map((s) => s.user.name) : [];
  const allOpen = lists.reduce((n, l) => n + l._count.todos, 0);
  const allOverdue = [...overdueByList.values()].reduce((a, b) => a + b, 0);
  const doneCount = views.filter((v) => v.status === "ERLEDIGT").length;
  // Listenbereich am PC ein-/ausgeblendet (Cookie aus ListPanelLayout)
  const listsCollapsed = jar.get("aufgaben-listen")?.value === "zu";

  return (
    <>
      <PageHeader
        title={tr("Aufgaben")}
        description={tr("Listen mit Status und Fälligkeit")}
        primary={
          !readOnly && (
            <TriggerButton event="neue-aufgabe">
              <Plus className="size-4" /> {tr("Neue Aufgabe")}</TriggerButton>
          )
        }
      />

      {justDeleted && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning bg-warning-soft px-4 py-3 text-sm"
        >
          <span>
            {tr("Liste „")}<strong>{justDeleted.name}</strong>{tr("“ wurde gelöscht.")}</span>
          <form action={restoreList.bind(null, justDeleted.id)}>
            <Button size="sm" variant="secondary">
              <Undo2 className="size-4" /> {tr("Rückgängig")}</Button>
          </form>
        </div>
      )}

      <RememberTodoView list={listParam} filter={filter} />
      <ListPanelLayout
        initialCollapsed={listsCollapsed}
        lists={
          <>
          <nav className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:px-0">
            {/* Gesamtübersicht über alle Listen, die der Nutzer sehen darf */}
            <Link
              href={listHref(ALL)}
              aria-current={allView ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium lg:mb-1 lg:border-b lg:border-border lg:pb-2.5",
                allView ? "bg-accent-soft text-accent" : "bg-surface text-text hover:bg-surface-2 lg:bg-transparent",
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <Layers className="size-4 shrink-0" />
                {tr("Alle Listen")}
              </span>
              {allOverdue ? (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger-soft px-1.5 py-0.5 text-xs font-semibold text-danger"
                  title={tr("{n} überfällig · {open} offen", { n: allOverdue, open: allOpen })}
                >
                  <TriangleAlert className="size-3.5" aria-hidden />
                  {allOpen}
                </span>
              ) : (
                <span className="text-xs text-muted">{allOpen}</span>
              )}
            </Link>
            {lists.map((l) => (
              <Link
                key={l.id}
                href={listHref(l.id)}
                aria-current={l.id === current?.id ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                  l.id === current?.id
                    ? "bg-accent-soft text-accent"
                    : "bg-surface text-text hover:bg-surface-2 lg:bg-transparent",
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  {l.shares.length > 0 ? (
                    <span
                      title={tr("Geteilt mit {v0}", { v0: l.shares.map((s) => s.user.name).join(", ") })}
                    >
                      <Users className="size-4 shrink-0" aria-label={tr("Geteilt")} />
                    </span>
                  ) : l.ownerId !== user.id ? (
                    // Nicht geteilt, aber über das Recht „Alle verwalten“ sichtbar
                    <span title={tr("Nicht geteilt, sichtbar durch dein Recht „Alle verwalten“")}>
                      <ShieldCheck
                        className="size-4 shrink-0"
                        aria-label={tr("Sichtbar durch Recht „Alle verwalten“")}
                      />
                    </span>
                  ) : null}
                  {l.name}
                  {l.ownerId !== user.id && (
                    <span className="font-normal text-muted">
                      · {firstNameOf(l.owner)}
                    </span>
                  )}
                </span>
                {overdueByList.get(l.id) ? (
                  <span
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger-soft px-1.5 py-0.5 text-xs font-semibold text-danger"
                    title={tr("{n} überfällig · {open} offen", { n: overdueByList.get(l.id)!, open: l._count.todos })}
                  >
                    <TriangleAlert className="size-3.5" aria-hidden />
                    {l._count.todos}
                    <span className="sr-only">{tr("({n} überfällig)", { n: overdueByList.get(l.id)! })}</span>
                  </span>
                ) : (
                  <span className="text-xs text-muted">{l._count.todos}</span>
                )}
              </Link>
            ))}
          </nav>
          {canCreate && (
            <NewListForm />
          )}
          {trash.length > 0 && (
            <details className="rounded-lg border border-border bg-surface px-3 py-2 text-sm">
              <summary className="cursor-pointer text-muted">
                <Trash2 className="mr-1 inline size-4" /> {tr("Gelöschte Listen (")}{trash.length})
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
                        {tr("gelöscht")}{" "}{tr.fmt(t.deletedAt, "d. MMM, HH:mm")}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5">
                      <form action={restoreList.bind(null, t.id)}>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={tr("„{name}“ wiederherstellen", { name: t.name })}
                          title={tr("Wiederherstellen")}
                        >
                          <RotateCcw className="size-4" />
                        </Button>
                      </form>
                      <form action={purgeTrashedList.bind(null, t.id)}>
                        <ConfirmButton
                          size="sm"
                          variant="ghost"
                          className="text-danger hover:bg-danger-soft"
                          confirm={tr("„{name}“ endgültig löschen?\n\nDie Liste und ihre Aufgaben lassen sich danach nicht mehr wiederherstellen.", { name: t.name })}
                          aria-label={tr("„{name}“ endgültig löschen", { name: t.name })}
                          title={tr("Endgültig löschen")}
                        >
                          <X className="size-4" />
                        </ConfirmButton>
                      </form>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">
                {tr("Werden nach 30 Tagen endgültig entfernt.")}</p>
            </details>
          )}
          </>
        }
      >
        {/* Aufgaben der Liste */}
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <ListPanelToggle />
                {current ? (
                  <ListTitle
                    key={current.id + current.name}
                    listId={current.id}
                    name={current.name}
                    canRename={permission === "owner" && canCreate}
                  />
                ) : (
                  <h2 className="text-lg font-semibold">{tr("Alle Listen")}</h2>
                )}
                {!current && (
                  <span className="text-sm text-muted">
                    {tr("Aufgaben aus {n} Listen, die du sehen darfst", { n: lists.length })}
                  </span>
                )}
                {current && current.ownerId !== user.id && (
                  <Badge>
                    {tr("von {name}", { name: current.owner.name })} ·{" "}
                    {permission === "read" ? tr("nur lesen") : tr("kann bearbeiten")}
                  </Badge>
                )}
              </div>
              {sharedNames.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span>{tr("Geteilt mit:")}</span>
                  {current!.shares.map((s) => (
                    <span
                      key={s.userId}
                      className="inline-flex items-center gap-1.5"
                    >
                      <Avatar
                        name={s.user.name}
                        className="size-5 text-[9px]"
                      />
                      <span className="text-text">{s.user.name}</span>
                      <span>({s.canEdit ? tr("bearbeiten") : tr("lesen")})</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <div
                className="flex rounded-lg border border-border bg-surface p-0.5"
                role="group"
                aria-label={tr("Ansicht")}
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
                  <List className="size-4" /> {tr("Tabelle")}</Link>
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
                  <Columns3 className="size-4" /> {tr("Board")}</Link>
              </div>
              {current && share && (
                <ShareDialog
                  type="todoList"
                  id={current.id}
                  path="/aufgaben"
                  users={otherUsers}
                  shares={current.shares}
                  ownerName={current.owner.name}
                />
              )}
              {current && permission === "owner" &&
                (current.ownerId !== user.id ||
                  lists.filter((l) => l.ownerId === user.id).length > 1) && (
                  <form action={deleteList.bind(null, current.id)}>
                    <ConfirmButton
                      confirm={tr("Die ganze Liste „{name}“ mit {length} {v2} löschen?\n\nDu kannst das danach unter „Gelöschte Listen“ 30 Tage lang rückgängig machen.", { name: current.name, length: allViews.length, v2: allViews.length === 1 ? tr("Aufgabe") : tr("Aufgaben") })}
                      variant="ghost"
                      size="sm"
                      className="text-danger hover:bg-danger-soft"
                      title={tr("Ganze Liste löschen")}
                    >
                      <Trash2 className="size-4" />
                      <span className="hidden sm:inline">{tr("Liste löschen")}</span>
                      <span className="sr-only sm:hidden">{tr("Liste löschen")}</span>
                    </ConfirmButton>
                  </form>
                )}
            </div>
          </div>

          {!readOnly && (
            <NewTodo
              lists={listOptions}
              listId={current ? current.id : null}
              people={people}
              today={toDateInput(new Date())}
              canGrant={can(user, "teilen")}
              meId={user.id}
              autoOpen={neu === "1"}
            />
          )}

          <nav
            aria-label={tr("Filter")}
            className="relative -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
          >
            {/* Von der Übersicht („Nur ich“): nur meine Aufgaben, per X wieder alle */}
            {onlyMine && (
              <Link
                href={`/aufgaben?liste=${listParam}${board ? "&ansicht=board" : ""}&filter=${filter}`}
                title={tr("Wieder alle Aufgaben zeigen")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-accent bg-accent px-3 py-1 text-sm font-medium text-accent-text"
              >
                <User className="size-3.5" /> {tr("Nur meine")} <X className="size-3.5" />
              </Link>
            )}
            {(Object.keys(FILTERS) as FilterKey[]).map((f) => {
              const count = views.filter(matches[f]).length;
              const active = f === filter;
              return (
                <Link
                  key={f}
                  href={filterHref(f)}
                  title={tr(FILTERS[f].hint)}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm",
                    active
                      ? "border-accent bg-accent-soft font-medium text-accent"
                      : "border-border bg-surface text-muted hover:text-text",
                  )}
                >
                  {tr(FILTERS[f].label)}
                  <span className="text-xs opacity-75">{count}</span>
                </Link>
              );
            })}
          </nav>

          {views.length === 0 ? (
            <Card>
              <EmptyState
                icon={<CheckSquare className="size-8" />}
                title={tr("Keine Aufgaben")}
                text={readOnly ? undefined : tr("Lege mit „Neue Aufgabe“ oben rechts deine erste Aufgabe an.")}
              />
            </Card>
          ) : shown.length === 0 ? (
            <Card>
              <EmptyState
                icon={<CheckSquare className="size-8" />}
                title={tr("Nichts gefunden")}
                text={tr("Keine Aufgaben für den Filter „{v0}“.", { v0: tr(FILTERS[filter].label) })}
              />
            </Card>
          ) : board ? (
            <KanbanBoard todos={shown} readOnly={readOnly} linkQuery={linkQuery} />
          ) : (
            <>
              <TodoTable
                todos={shown}
                readOnly={readOnly}
                showList={allView}
                linkQuery={linkQuery}
                savedWidths={prefs?.todoColumns ?? null}
              />
              <p className="mt-2 text-xs text-muted">
                {tr("{shown} von {total} Aufgaben · {done} erledigt", { shown: shown.length, total: views.length, done: doneCount })}
              </p>
            </>
          )}
        </div>
      </ListPanelLayout>
    </>
  );
}
