import { getT } from "@/server/i18n";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { addDays, endOfDay, isBefore, startOfDay, startOfToday } from "date-fns";
import { AlertTriangle, CalendarDays, CheckSquare, FileText, Mail, Phone, Plus, Star, Timer, Upload, UserPlus } from "lucide-react";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { notHidden } from "@/server/hidden-events";
import { canSee, canSeeDocument, myEvents, myOpenTodos, permissionOf } from "@/server/access";
import { assigneeInclude, assigneeNames } from "@/server/todo-assignees";
import { firstNameOf } from "@/lib/person";
import { isFavoriteOf } from "@/server/favorites";
import { buttonClass, Card, CardHeader, EmptyState, cn } from "@/components/ui";
import { Avatar } from "@/components/user-menu";
import { FileIcon } from "@/components/file-icon";
import { dateOnly } from "@/lib/format";
import { TodoRow } from "@/app/(app)/aufgaben/todo-row";
import { expandEvents, overlapsRange } from "@/lib/recurrence";
import { NewsCard, NewsCardSkeleton } from "@/components/news-card";
import { DayCard, WeatherCard } from "@/components/day-card";
import { UpcomingEvent } from "@/components/upcoming-event";
import { PLACEHOLDER_DOMAIN } from "@/lib/login-name";
import { AMOUNT, isReportWidget, normalizeHidden, normalizeLayout, reportIdOf, widgetLabel, type LayoutItem, type Size, type Widget, type WidgetKey } from "@/lib/dashboard";
import { parseSavedReports, reportHref } from "@/lib/reports";
import { runReport } from "@/server/reports";
import { ReportView } from "@/components/report-view";

export type DashboardScope = "ich" | "alle";

export type DashboardData = {
  /** Gespeichertes Layout (alle Bereiche, auch ausgeblendete) */
  layout: LayoutItem[];
  hidden: Widget[];
  /** Bereiche, die der Nutzer mit seinen Rechten haben kann */
  available: Widget[];
  /**
   * Aufgaben-Kacheln und Aufgaben-Bereich: „ich“ = nur meine, „alle“ = alle sichtbaren Listen.
   * `scopeToggle`: Der Nutzer darf umschalten (nur wer alle Aufgaben sehen darf, also Admins).
   */
  scope: DashboardScope;
  scopeToggle: boolean;
  /** Gespeicherte eigene Auswertungen (Auswahl unter „Anpassen“) */
  reports: { id: string; name: string }[];
  /** Gerenderte Bereiche in Layout-Reihenfolge (nur sichtbare), mit der gewählten Größe und Namen */
  widgets: { key: WidgetKey; size: Size; label: string; node: ReactNode }[];
};

/**
 * Lädt alle Bereiche der Übersicht in der Größe, die der Nutzer gewählt hat.
 * `big`: Big-Screen-Ansicht, jeder Bereich zeigt dann so viel wie in „Groß“.
 */
export async function loadDashboard(user: Actor, now: Date, big = false): Promise<DashboardData> {
  const tr = await getT();
  const today = startOfToday();
  const show = {
    aufgaben: can(user, "aufgaben.sehen"),
    kontakte: can(user, "kontakte.sehen"),
    dokumente: can(user, "dokumente.sehen"),
  };
  const simple = !show.aufgaben && !show.kontakte && !show.dokumente;
  const me = await db.user.findUnique({
    where: { id: user.id },
    select: { dashboardHidden: true, dashboardLayout: true, dashboardScope: true, favoriteTeam: true, newsTopics: true, weatherCity: true, savedReports: true },
  });
  const saved = parseSavedReports(me?.savedReports);
  const savedById = new Map(saved.map((r) => [r.id, r]));
  const layout = normalizeLayout(me?.dashboardLayout);
  const hidden = normalizeHidden(me?.dashboardHidden ?? [], me?.dashboardLayout);
  const sizeOf = (w: Widget): Size => (big ? "l" : layout.find((l) => l.key === w)!.size);
  const n = (w: keyof typeof AMOUNT) => AMOUNT[w][sizeOf(w)];

  const available: Widget[] = simple
    ? ["tag", "wetter", "termine", "nachrichten"]
    : ["tag", "wetter", "zahlen", "schnell", "termine", "nachrichten"];
  if (show.aufgaben) available.push("aufgaben");
  if (show.dokumente) available.push("dokumente");
  if (show.kontakte) available.push("favoriten");
  const on = (w: Widget) => available.includes(w) && !hidden.includes(w) && !(big && w === "schnell");

  // Aufgaben-Kacheln und Aufgaben-Bereich zählen dieselben Aufgaben, damit die Zahlen zur Liste passen:
  // „ich“ = mir zugewiesen oder niemandem zugewiesen in meinen eigenen/mit mir geteilten Listen,
  // „alle“ = alle offenen Aufgaben aller sichtbaren Listen (wie „Aufgaben → Alle Listen“).
  // Umschalten dürfen nur Nutzer, die alle Aufgaben sehen (Admins); alle anderen sehen ihre eigenen.
  const scopeToggle = show.aufgaben && can(user, "aufgaben.alle");
  const scope: DashboardScope = scopeToggle && me?.dashboardScope === "alle" ? "alle" : "ich";
  const openTodoWhere =
    scope === "alle" ? { status: { not: "ERLEDIGT" as const }, list: canSee(user, "aufgaben") } : myOpenTodos(user);
  // Termine: auch für Admins nur eigene, geteilte und öffentliche (alle Termine gibt es im Kalender)
  const eventWhere = myEvents(user);
  const horizon = simple ? addDays(now, 90) : addDays(today, 15);
  const notHiddenWhere = await notHidden(user.id);

  const [todayRaw, upcomingRaw, openCount, overdueCount, todos, docs, inProgressCount, favorites, favTeam] = await Promise.all([
    on("zahlen")
      ? db.event.findMany({ where: { AND: [eventWhere, notHiddenWhere, overlapsRange(startOfDay(now), endOfDay(now))] } })
      : [],
    on("termine") ? db.event.findMany({ where: { AND: [eventWhere, notHiddenWhere, overlapsRange(now, horizon)] } }) : [],
    show.aufgaben && on("zahlen") ? db.todo.count({ where: openTodoWhere }) : 0,
    show.aufgaben && on("zahlen") ? db.todo.count({ where: { ...openTodoWhere, dueDate: { lt: dateOnly(now) } } }) : 0,
    on("aufgaben")
      ? db.todo.findMany({
          where: openTodoWhere,
          include: { list: { include: { shares: true, owner: { select: { name: true, firstName: true } } } }, ...assigneeInclude },
          orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { priority: "desc" }, { createdAt: "asc" }],
          take: n("aufgaben"),
        })
      : [],
    on("dokumente")
      ? db.document.findMany({ where: { AND: [canSeeDocument(user), { isTemplate: false }] }, orderBy: { createdAt: "desc" }, take: n("dokumente") })
      : [],
    show.aufgaben && on("zahlen") ? db.todo.count({ where: { ...openTodoWhere, status: "IN_ARBEIT" } }) : 0,
    on("favoriten")
      ? db.contact.findMany({
          // Nur meine eigenen Favoriten (Favoriten sind pro Nutzer)
          where: { AND: [canSee(user, "kontakte"), isFavoriteOf(user.id)] },
          orderBy: { firstName: "asc" },
          take: n("favoriten"),
        })
      : [],
    on("favoriten")
      ? db.user.findMany({
          where: { banned: false, id: { in: me?.favoriteTeam ?? [] } },
          select: { id: true, name: true, email: true, phone: true, mobile: true },
          orderBy: { name: "asc" },
          take: n("favoriten"),
        })
      : [],
  ]);

  const nodes: Partial<Record<Widget, ReactNode>> = {};

  nodes.tag = <DayCard user={user} now={now} />;
  if (on("wetter") && me?.weatherCity)
    nodes.wetter = (
      <Suspense fallback={<Card className="h-full min-h-28" />}>
        <WeatherCard userId={user.id} size={sizeOf("wetter")} />
      </Suspense>
    );

  if (on("zahlen")) {
    // „Nur ich“ führt in „Alle Listen“ mit dem Zusatz „nur meine“, damit dort dieselbe Zahl erscheint
    const mine = scope === "ich" ? "&fuer=mich" : "";
    const stats = [
      { label: tr("Termine heute"), value: expandEvents(todayRaw, startOfDay(now), endOfDay(now)).length, icon: CalendarDays, href: "/kalender", tone: "accent", on: true },
      { label: tr("Offene Aufgaben"), value: openCount, icon: CheckSquare, href: `/aufgaben?liste=alle&filter=offen${mine}`, tone: "accent", on: show.aufgaben },
      { label: tr("Überfällige Aufgaben"), value: overdueCount, icon: AlertTriangle, href: `/aufgaben?liste=alle&filter=ueberfaellig${mine}`, tone: overdueCount ? "danger" : "muted", on: show.aufgaben },
      { label: tr("In Arbeit"), value: inProgressCount, icon: Timer, href: `/aufgaben?liste=alle&filter=arbeit${mine}`, tone: "accent", on: show.aufgaben },
    ].filter((x) => x.on);
    nodes.zahlen = (
      <div className="grid h-full grid-cols-2 gap-3 @2xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, href, tone }) => (
          <Link key={label} href={href} className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 transition hover:border-accent/50">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted">{label}</span>
              <Icon className={cn("size-4 shrink-0", tone === "danger" ? "text-danger" : tone === "muted" ? "text-muted" : "text-accent")} />
            </div>
            <p className={cn("mt-2 text-3xl font-semibold tabular-nums", tone === "danger" && "text-danger")}>{value}</p>
          </Link>
        ))}
      </div>
    );
  }

  if (on("schnell")) {
    const quick = [
      { href: "/kalender/neu", label: tr("Termin"), icon: Plus, on: can(user, "kalender.anlegen") },
      { href: "/aufgaben?neu=1", label: tr("Aufgabe"), icon: Plus, on: can(user, "aufgaben.anlegen") },
      { href: "/kontakte/neu", label: tr("Kontakt"), icon: UserPlus, on: can(user, "kontakte.anlegen") },
      { href: "/dokumente", label: tr("Dokument"), icon: Upload, on: can(user, "dokumente.anlegen") },
    ].filter((x) => x.on);
    if (quick.length)
      nodes.schnell = (
        // Knöpfe teilen sich die ganze Breite des Bereichs, bei wenig Platz zwei je Zeile
        <div className="flex flex-wrap gap-2">
          {quick.map(({ href, label, icon: Icon }) => (
            <Link key={label} href={href} className={cn(buttonClass("secondary", "sm"), "min-w-[8rem] flex-1 justify-center")}>
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </div>
      );
  }

  if (on("termine")) {
    const own = can(user, "kalender.sehen");
    const upcoming = expandEvents(upcomingRaw, now, horizon)
      .filter((e) => e.end > now)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .slice(0, n("termine"));
    nodes.termine = (
      <Card className="h-full overflow-hidden">
        <CardHeader
          title={simple ? (own ? tr("Kommende Termine") : tr("Kommende öffentliche Termine")) : tr("Nächste Termine")}
          icon={<CalendarDays className="size-4 text-accent" />}
          action={<Link href="/kalender" className="text-sm text-accent hover:underline">{tr("Kalender")}</Link>}
        />
        {upcoming.length === 0 ? (
          <EmptyState title={tr("Keine Termine in den nächsten Tagen")} />
        ) : (
          <ul className="divide-y divide-border">
            {upcoming.map((e) => (
              <UpcomingEvent
                key={e.key}
                serverNow={now.getTime()}
                detailed={sizeOf("termine") === "l"}
                e={{
                  key: e.key,
                  id: e.id,
                  title: e.title,
                  start: e.start.getTime(),
                  end: e.end.getTime(),
                  allDay: e.allDay,
                  location: e.location,
                  category: e.category,
                }}
              />
            ))}
          </ul>
        )}
      </Card>
    );
  }

  if (on("aufgaben")) {
    nodes.aufgaben = (
      <Card className="h-full overflow-hidden">
        <CardHeader
          title={scope === "alle" ? tr("Alle Aufgaben") : tr("Meine Aufgaben")}
          icon={<CheckSquare className="size-4 text-accent" />}
          action={
            <Link
              href={`/aufgaben?liste=alle&filter=offen${scope === "ich" ? "&fuer=mich" : ""}`}
              className="text-sm text-accent hover:underline"
            >
              {tr("Aufgaben")}
            </Link>
          }
        />
        {todos.length === 0 ? (
          <EmptyState title={tr("Alles erledigt")} text={tr("Keine offenen Aufgaben.")} />
        ) : (
          <ul className="flex flex-col gap-2 p-3">
            {todos.map((t) => (
              <TodoRow
                key={t.id}
                readOnly={permissionOf(t.list, user, "aufgaben") === "read"}
                todo={{
                  id: t.id,
                  title: t.title,
                  status: t.status,
                  priority: t.priority,
                  dueLabel: t.dueDate ? tr.relativeDay(t.dueDate) : null,
                  overdue: !!t.dueDate && isBefore(t.dueDate, today),
                  // „Alles“: Liste (mit Besitzer, falls fremd) und Zuständige, damit klar ist, wessen Aufgabe es ist
                  assigneeName:
                    scope === "alle"
                      ? [
                          t.list.ownerId === user.id ? t.list.name : `${t.list.name} · ${firstNameOf(t.list.owner)}`,
                          assigneeNames(t).join(", ") || tr("Nicht zugewiesen"),
                        ].join(" · ")
                      : t.list.name,
                }}
              />
            ))}
          </ul>
        )}
      </Card>
    );
  }

  if (on("dokumente")) {
    nodes.dokumente = (
      <Card className="h-full overflow-hidden">
        <CardHeader
          title={tr("Zuletzt abgelegt")}
          icon={<FileText className="size-4 text-accent" />}
          action={<Link href="/dokumente" className="text-sm text-accent hover:underline">{tr("Dokumente")}</Link>}
        />
        {docs.length === 0 ? (
          <EmptyState title={tr("Noch keine Dokumente")} />
        ) : (
          <ul className="divide-y divide-border">
            {docs.map((d) => (
              <li key={d.id}>
                <Link prefetch={false} href={`/dokumente/${d.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                  <FileIcon mimeType={d.mimeType} className="size-4 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate text-sm">{d.name}</span>
                  <span className="shrink-0 text-xs text-muted">{tr.fromNow(d.createdAt, now)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }

  if (on("favoriten")) {
    const rows = [
      ...favTeam.map((m) => ({
        key: `t-${m.id}`,
        name: m.name,
        tel: m.mobile ?? m.phone,
        email: m.email.endsWith(`@${PLACEHOLDER_DOMAIN}`) ? null : m.email,
        href: `/kontakte/team/${m.id}`,
      })),
      ...favorites.map((c) => ({
        key: c.id,
        name: [c.firstName, c.lastName].filter(Boolean).join(" "),
        tel: c.mobile ?? c.phone,
        email: c.email,
        href: `/kontakte/${c.id}`,
      })),
    ].slice(0, n("favoriten"));
    nodes.favoriten = (
      <Card className="h-full overflow-hidden">
        <CardHeader
          title={tr("Favoriten")}
          icon={<Star className="size-4 text-accent" />}
          action={<Link href="/kontakte?ansicht=favoriten" className="text-sm text-accent hover:underline">{tr("Alle Favoriten")}</Link>}
        />
        {rows.length === 0 ? (
          <EmptyState title={tr("Keine Favoriten")} text={tr("Markiere Kontakte als Favorit, um sie hier zu sehen.")} />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map(({ key, name, tel, email, href }) => (
              <li key={key} className="flex items-center gap-2 px-4 py-2">
                <Avatar name={name} />
                <Link prefetch={false} href={href} className="ml-1 min-w-0 flex-1 truncate text-sm font-medium hover:text-accent">
                  {name}
                </Link>
                {email && (
                  <a href={`mailto:${email}`} className={buttonClass("ghost", "sm")} aria-label={tr("E-Mail an {name}", { name })} title={email}>
                    <Mail className="size-4" />
                  </a>
                )}
                {tel && (
                  <a href={`tel:${tel}`} className={buttonClass("ghost", "sm")} aria-label={tr("{name} anrufen", { name })} title={tel}>
                    <Phone className="size-4" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }

  if (on("nachrichten") && (me?.newsTopics.length ?? 0) > 0) {
    nodes.nachrichten = (
      <Suspense fallback={<NewsCardSkeleton />}>
        <NewsCard userId={user.id} limit={n("nachrichten")} />
      </Suspense>
    );
  }

  // Eigene Auswertungen: nur die, die im Layout stehen und noch gespeichert sind. Rechte prüft runReport.
  const reportItems = layout.filter((l) => isReportWidget(l.key) && savedById.has(reportIdOf(l.key as `bericht:${string}`)));
  const reportNodes = new Map(
    await Promise.all(
      reportItems.map(async (l) => {
        const r = savedById.get(reportIdOf(l.key as `bericht:${string}`))!;
        const result = await runReport(user, r.params);
        const node = (
          <ReportView result={result} display={r.params.als} name={r.name} href={reportHref(r.params, r.id)} compact={!big && l.size === "s"} />
        );
        return [l.key, { label: r.name, node }] as const;
      }),
    ),
  );

  const widgets = layout.flatMap((l): DashboardData["widgets"] => {
    if (isReportWidget(l.key)) {
      const r = reportNodes.get(l.key);
      return r ? [{ key: l.key, size: l.size, label: r.label, node: r.node }] : [];
    }
    const key = l.key as Widget;
    return on(key) && nodes[key] ? [{ key, size: l.size, label: tr(widgetLabel(key)), node: nodes[key] }] : [];
  });
  return { layout, hidden, available, scope, scopeToggle, reports: saved.map((r) => ({ id: r.id, name: r.name })), widgets };
}
