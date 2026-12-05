import Link from "next/link";
import { addDays, endOfDay, isBefore, isSameDay, startOfDay, startOfToday } from "date-fns";
import { AlertTriangle, CalendarDays, CheckSquare, FileText, Phone, Plus, Star, Upload, UserPlus } from "lucide-react";
import { db } from "@/lib/db";
import { can, requireUser, type Actor } from "@/lib/session";
import { notHidden } from "@/server/hidden-events";
import { canSee, canSeeEvent, permissionOf } from "@/server/access";
import { buttonClass, Card, CardHeader, EmptyState, cn } from "@/components/ui";
import { Avatar } from "@/components/user-menu";
import { FileIcon } from "@/components/file-icon";
import { dateOnly, fmt, fromNow, relativeDay } from "@/lib/format";
import { TodoItem } from "./aufgaben/todo-item";
import { expandEvents, overlapsRange } from "@/lib/recurrence";
import { Suspense } from "react";
import { NewsCard, NewsCardSkeleton } from "@/components/news-card";
import { DayCard } from "@/components/day-card";
import { DashboardCustomizer } from "@/components/dashboard-customizer";
import { isWidget, type Widget } from "@/lib/dashboard";

export const metadata = { title: "Übersicht" };

function greeting(now: Date) {
  const h = now.getHours();
  return h < 11 ? "Guten Morgen" : h < 18 ? "Hallo" : "Guten Abend";
}

export default async function Dashboard() {
  const user = await requireUser();
  const now = new Date();
  const today = startOfToday();

  const show = {
    aufgaben: can(user, "aufgaben.sehen"),
    kontakte: can(user, "kontakte.sehen"),
    dokumente: can(user, "dokumente.sehen"),
  };
  const hiddenList = await hiddenWidgets(user.id);
  const hidden = new Set(hiddenList);
  const on = (w: Widget) => !hidden.has(w);
  const available: Widget[] = ["tag", "zahlen", "schnell", "termine", "nachrichten"];
  if (show.aufgaben) available.push("aufgaben");
  if (show.dokumente) available.push("dokumente");
  if (show.kontakte) available.push("favoriten");
  // Wer nur Termine sehen darf (z. B. Gäste), bekommt eine schlanke Übersicht
  if (!show.aufgaben && !show.kontakte && !show.dokumente)
    return <SimpleDashboard user={user} now={now} hidden={hiddenList} />;

  // Offene Aufgaben: aus sichtbaren Listen, die mir zugewiesen oder nicht zugewiesen sind
  const openTodoWhere = {
    status: { not: "ERLEDIGT" as const },
    list: canSee(user, "aufgaben"),
    OR: [{ assigneeId: user.id }, { assigneeId: null }],
  };

  const [todayRaw, upcomingRaw, openCount, overdueCount, todos, docs, docCount, favorites] = await Promise.all([
    db.event.findMany({ where: { AND: [canSeeEvent(user), await notHidden(user.id), overlapsRange(startOfDay(now), endOfDay(now))] } }),
    db.event.findMany({ where: { AND: [canSeeEvent(user), await notHidden(user.id), overlapsRange(now, addDays(today, 8))] } }),
    db.todo.count({ where: openTodoWhere }),
    db.todo.count({ where: { ...openTodoWhere, dueDate: { lt: dateOnly(now) } } }),
    db.todo.findMany({
      where: openTodoWhere,
      include: {
        assignee: { select: { name: true } },
        list: { include: { shares: true } },
      },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { priority: "desc" }, { createdAt: "asc" }],
      take: 7,
    }),
    db.document.findMany({
      where: canSee(user, "dokumente"),
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    db.document.count({ where: canSee(user, "dokumente") }),
    db.contact.findMany({
      where: { ...canSee(user, "kontakte"), favorite: true },
      orderBy: { firstName: "asc" },
      take: 6,
    }),
  ]);

  // Als Favorit markierte Team-Kontakte (andere Nutzer der App)
  const favTeam = show.kontakte
    ? await db.user.findMany({
        where: {
          banned: false,
          id: {
            in:
              (await db.user.findUnique({ where: { id: user.id }, select: { favoriteTeam: true } }))?.favoriteTeam ??
              [],
          },
        },
        select: { id: true, name: true, phone: true, mobile: true },
        orderBy: { name: "asc" },
        take: 6,
      })
    : [];
  const favoriteRows = [
    ...favTeam.map((m) => ({ key: `t-${m.id}`, name: m.name, tel: m.mobile ?? m.phone, href: `/kontakte/team/${m.id}` })),
    ...favorites.map((c) => ({
      key: c.id,
      name: [c.firstName, c.lastName].filter(Boolean).join(" "),
      tel: c.mobile ?? c.phone,
      href: `/kontakte/${c.id}`,
    })),
  ].slice(0, 8);

  const todayEvents = expandEvents(todayRaw, startOfDay(now), endOfDay(now)).length;
  const upcoming = expandEvents(upcomingRaw, now, addDays(today, 8))
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, 6);

  const stats = [
    {
      label: "Termine heute",
      value: todayEvents,
      icon: CalendarDays,
      href: "/kalender",
      tone: "accent",
      on: true,
    },
    {
      label: "Offene Aufgaben",
      value: openCount,
      icon: CheckSquare,
      href: "/aufgaben",
      tone: "accent",
      on: show.aufgaben,
    },
    {
      label: "Überfällig",
      value: overdueCount,
      icon: AlertTriangle,
      href: "/aufgaben",
      tone: overdueCount ? "danger" : "muted",
      on: show.aufgaben,
    },
    {
      label: "Dokumente",
      value: docCount,
      icon: FileText,
      href: "/dokumente",
      tone: "accent",
      on: show.dokumente,
    },
  ].filter((x) => x.on);
  const quick = [
    {
      href: "/kalender/neu",
      label: "Termin",
      icon: Plus,
      on: can(user, "kalender.anlegen"),
    },
    {
      href: "/aufgaben",
      label: "Aufgabe",
      icon: Plus,
      on: can(user, "aufgaben.anlegen"),
    },
    {
      href: "/kontakte/neu",
      label: "Kontakt",
      icon: UserPlus,
      on: can(user, "kontakte.anlegen"),
    },
    {
      href: "/dokumente",
      label: "Dokument",
      icon: Upload,
      on: can(user, "dokumente.anlegen"),
    },
  ].filter((x) => x.on);

  return (
    <>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{fmt(now, "EEEE, d. MMMM yyyy")}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {greeting(now)}, {user.name.split(" ")[0]}
          </h1>
        </div>
        <DashboardCustomizer hidden={hiddenList} available={available} />
      </div>

      {on("tag") && <DayCard user={user} now={now} />}

      {/* Kennzahlen */}
      {on("zahlen") && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map(({ label, value, icon: Icon, href, tone }) => (
            <Link
              key={label}
              href={href}
              className="rounded-xl border border-border bg-surface p-4 transition hover:border-accent/50"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted">{label}</span>
                <Icon
                  className={cn(
                    "size-4",
                    tone === "danger" ? "text-danger" : tone === "muted" ? "text-muted" : "text-accent",
                  )}
                />
              </div>
              <p className={cn("mt-2 text-3xl font-semibold tabular-nums", tone === "danger" && "text-danger")}>
                {value}
              </p>
            </Link>
          ))}
        </div>
      )}

      {/* Schnellaktionen */}
      {on("schnell") && quick.length > 0 && (
        <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          {quick.map(({ href, label, icon: Icon }) => (
            <Link key={label} href={href} className={cn(buttonClass("secondary", "sm"), "shrink-0")}>
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {on("termine") && (
          <Card>
            <CardHeader
              title="Nächste Termine"
              icon={<CalendarDays className="size-4 text-accent" />}
              action={
                <Link href="/kalender" className="text-sm text-accent hover:underline">
                  Kalender
                </Link>
              }
            />
            {upcoming.length === 0 ? (
              <EmptyState title="Keine Termine in den nächsten Tagen" />
            ) : (
              <ul className="divide-y divide-border">
                {upcoming.map((e) => {
                  const running = e.start <= now;
                  return (
                    <li key={e.key}>
                      <Link href={`/kalender/${e.id}?zurueck=uebersicht`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                        <div className="w-14 shrink-0 text-center">
                          <p className="text-[11px] text-muted uppercase">{fmt(e.start, "EEE")}</p>
                          <p className="text-lg leading-none font-semibold">{fmt(e.start, "d")}</p>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{e.title}</p>
                          <p className="truncate text-xs text-muted">
                            {running
                              ? "läuft gerade"
                              : `${relativeDay(e.start)}${e.allDay ? ", ganztags" : `, ${fmt(e.start, "HH:mm")} Uhr`}`}
                            {e.location && ` · ${e.location}`}
                          </p>
                        </div>
                        {!running && isSameDay(e.start, now) && !e.allDay && (
                          <span className="shrink-0 text-xs text-accent">{fromNow(e.start)}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}

        {show.aufgaben && on("aufgaben") && (
          <Card>
            <CardHeader
              title="Meine Aufgaben"
              icon={<CheckSquare className="size-4 text-accent" />}
              action={
                <Link href="/aufgaben" className="text-sm text-accent hover:underline">
                  Alle Aufgaben
                </Link>
              }
            />
            {todos.length === 0 ? (
              <EmptyState title="Alles erledigt" text="Keine offenen Aufgaben." />
            ) : (
              <ul className="flex flex-col gap-2 p-3">
                {todos.map((t) => (
                  <TodoItem
                    key={t.id}
                    readOnly={permissionOf(t.list, user, "aufgaben") === "read"}
                    todo={{
                      id: t.id,
                      title: t.title,
                      status: t.status,
                      priority: t.priority,
                      dueLabel: t.dueDate ? relativeDay(t.dueDate) : null,
                      overdue: !!t.dueDate && isBefore(t.dueDate, today),
                      assigneeName: t.list.name,
                    }}
                  />
                ))}
              </ul>
            )}
          </Card>
        )}

        {show.dokumente && on("dokumente") && (
          <Card>
            <CardHeader
              title="Zuletzt abgelegt"
              icon={<FileText className="size-4 text-accent" />}
              action={
                <Link href="/dokumente" className="text-sm text-accent hover:underline">
                  Dokumente
                </Link>
              }
            />
            {docs.length === 0 ? (
              <EmptyState title="Noch keine Dokumente" />
            ) : (
              <ul className="divide-y divide-border">
                {docs.map((d) => (
                  <li key={d.id}>
                    <Link
                      href={`/dokumente/${d.id}`}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2"
                    >
                      <FileIcon mimeType={d.mimeType} className="size-4 shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate text-sm">{d.name}</span>
                      <span className="shrink-0 text-xs text-muted">{fromNow(d.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {show.kontakte && on("favoriten") && (
          <Card>
            <CardHeader
              title="Favoriten"
              icon={<Star className="size-4 text-accent" />}
              action={
                <Link href="/kontakte" className="text-sm text-accent hover:underline">
                  Kontakte
                </Link>
              }
            />
            {favoriteRows.length === 0 ? (
              <EmptyState title="Keine Favoriten" text="Markiere Kontakte als Favorit, um sie hier zu sehen." />
            ) : (
              <ul className="divide-y divide-border">
                {favoriteRows.map(({ key, name, tel, href }) => {
                  return (
                    <li key={key} className="flex items-center gap-3 px-4 py-2.5">
                      <Avatar name={name} />
                      <Link
                        href={href}
                        className="min-w-0 flex-1 truncate text-sm font-medium hover:text-accent"
                      >
                        {name}
                      </Link>
                      {tel && (
                        <a href={`tel:${tel}`} className={buttonClass("ghost", "sm")} aria-label={`${name} anrufen`}>
                          <Phone className="size-4" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}

        {on("nachrichten") && (
          <Suspense fallback={<NewsCardSkeleton />}>
            <NewsCard userId={user.id} />
          </Suspense>
        )}
      </div>
      {available.every((w) => hidden.has(w)) && (
        <p className="text-sm text-muted">Alle Bereiche sind ausgeblendet. Über „Anpassen“ holst du sie zurück.</p>
      )}
    </>
  );
}

/** Schlanke Übersicht (z. B. für Gäste: nur die kommenden öffentlichen Termine. */
async function hiddenWidgets(userId: string): Promise<Widget[]> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { dashboardHidden: true } });
  return (u?.dashboardHidden ?? []).filter(isWidget);
}

async function SimpleDashboard({ user, now, hidden }: { user: Actor; now: Date; hidden: Widget[] }) {
  const on = (w: Widget) => !hidden.includes(w);
  const own = can(user, "kalender.sehen");
  const horizon = addDays(now, 90);
  const events = expandEvents(
    await db.event.findMany({ where: { AND: [canSeeEvent(user), await notHidden(user.id), overlapsRange(now, horizon)] } }),
    now,
    horizon,
  )
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, 10);
  return (
    <>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{fmt(now, "EEEE, d. MMMM yyyy")}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {greeting(now)}, {user.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {own ? "Hier siehst du deine nächsten Termine." : "Du siehst die öffentlichen Termine."}
          </p>
        </div>
        <DashboardCustomizer hidden={hidden} available={["tag", "termine", "nachrichten"]} />
      </div>
      {on("tag") && (
        <div className="max-w-2xl">
          <DayCard user={user} now={now} />
        </div>
      )}
      {on("termine") && (
        <Card className="max-w-2xl">
          <CardHeader
            title={own ? "Kommende Termine" : "Kommende öffentliche Termine"}
            icon={<CalendarDays className="size-4 text-accent" />}
            action={
              <Link href="/kalender" className="text-sm text-accent hover:underline">
                Kalender
              </Link>
            }
          />
          {events.length === 0 ? (
            <EmptyState title="Keine Termine geplant" />
          ) : (
            <ul className="divide-y divide-border">
              {events.map((e) => (
                <li key={e.key}>
                  <Link href={`/kalender/${e.id}?zurueck=uebersicht`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                    <div className="w-14 shrink-0 text-center">
                      <p className="text-[11px] text-muted uppercase">{fmt(e.start, "EEE")}</p>
                      <p className="text-lg leading-none font-semibold">{fmt(e.start, "d")}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{e.title}</p>
                      <p className="truncate text-xs text-muted">
                        {relativeDay(e.start)}
                        {e.allDay ? ", ganztags" : `, ${fmt(e.start, "HH:mm")} Uhr`}
                        {e.location && ` · ${e.location}`}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {on("nachrichten") && (
        <div className="mt-6 max-w-2xl">
          <Suspense fallback={<NewsCardSkeleton />}>
            <NewsCard userId={user.id} />
          </Suspense>
        </div>
      )}
    </>
  );
}
