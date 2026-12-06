import { getT } from "@/server/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isBefore, startOfToday } from "date-fns";
import { Star, CalendarDays, CheckSquare, Pencil } from "lucide-react";
import { PersonDetails } from "@/components/person-details";
import { firstNameOf } from "@/lib/person";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSee, canSeeEvent } from "@/server/access";
import { getTeamMember } from "@/server/team";
import { ROLE_LABELS } from "@/lib/permissions";
import { Badge, buttonClass, Card, CardHeader, cn, EmptyState, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/user-menu";
import { statusLabel } from "@/lib/todo-labels";
import { addDays } from "date-fns";
import { expandEvents, overlapsRange } from "@/lib/recurrence";
import { toggleTeamFavorite } from "../../actions";
import { DetailShell } from "@/components/detail-shell";
import { ContactButtons } from "@/components/contact-buttons";
import { backFrom } from "@/lib/back";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Team") };
}

/** Ein Nutzer der App als Kontakt, mit gemeinsamen Terminen und zugewiesenen Aufgaben. */
export default async function TeamMemberPage({ params, searchParams }: PageProps<"/kontakte/team/[id]">) {
  const tr = await getT();
  const user = await requirePermission("kontakte.sehen");
  const { id } = await params;
  const backHref = backFrom((await searchParams).zurueck, "/kontakte?ansicht=team");
  const m = await getTeamMember(user, id);
  if (!m) notFound();
  const self = m.id === user.id;
  const now = new Date();

  const horizon = addDays(now, 90);
  const [eventsRaw, todos] = await Promise.all([
    // Gemeinsame Termine: ich UND die Person sind beteiligt (Besitzer oder eingeladen).
    // Das Admin-Recht „Alle verwalten“ zählt hier bewusst nicht, sonst sähe ein Admin alle Termine der Person.
    db.event.findMany({
      where: {
        AND: [
          canSeeEvent(user),
          overlapsRange(now, horizon),
          { OR: [{ ownerId: m.id }, { shares: { some: { userId: m.id } } }] },
          { OR: [{ ownerId: user.id }, { shares: { some: { userId: user.id } } }] },
        ],
      },
    }),
    // Offene Aufgaben der Person aus Listen, die ich sehen darf
    can(user, "aufgaben.sehen")
      ? db.todo.findMany({
          where: { assignees: { some: { userId: m.id } }, status: { not: "ERLEDIGT" }, list: canSee(user, "aufgaben") },
          include: { list: { select: { name: true } } },
          orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }],
          take: 8,
        })
      : Promise.resolve(null),
  ]);

  const events = expandEvents(eventsRaw, now, horizon)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, 5);

  const today = startOfToday();
  const me = await db.user.findUnique({ where: { id: user.id }, select: { favoriteTeam: true } });
  const favorite = me?.favoriteTeam.includes(m.id) ?? false;

  return (
    <DetailShell backHref={backHref} className="max-w-2xl">
      <PageHeader
        title={tr("Team")}
        action={
          <div className="flex items-center gap-2">
            <form action={toggleTeamFavorite.bind(null, m.id)}>
              <button
                className={buttonClass("secondary", "sm")}
                aria-pressed={favorite}
                title={favorite ? tr("Nicht mehr Favorit") : tr("Als Favorit markieren")}
              >
                <Star className={cn("size-4", favorite && "fill-warning text-warning")} />
                {favorite ? tr("Favorit") : tr("Als Favorit")}
              </button>
            </form>
            {!self && <ContactButtons email={m.email} phone={m.phone} mobile={m.mobile} both />}
            {!self && user.role === "admin" && (
              <Link href={`/admin/nutzer/${m.id}`} className={buttonClass("secondary", "sm")}>
                <Pencil className="size-4" /> {tr("Profil bearbeiten")}</Link>
            )}
            {self && (
              <Link href="/einstellungen" className={buttonClass("secondary", "sm")}>
                <Pencil className="size-4" /> {tr("Meine Daten bearbeiten")}</Link>
            )}
          </div>
        }
      />
      <div className="flex flex-col gap-5">
        <Card className="p-5">
          <div className="mb-5 flex items-center gap-4">
            <Avatar name={m.name} className="size-14 text-lg" />
            <div>
              <h2 className="flex items-center gap-2 text-xl font-semibold">
                {m.name}
                {favorite && <Star className="size-4 fill-warning text-warning" aria-label={tr("Favorit")} />}
              </h2>
              {(m.position || m.company) && <p className="text-muted">{[m.position, m.company].filter(Boolean).join(" · ")}</p>}
              <div className="mt-1 flex gap-2">
                <Badge tone="accent">{tr("Team")}</Badge>
                <Badge>{tr(ROLE_LABELS[m.role] ?? m.role)}</Badge>
              </div>
            </div>
          </div>
          <PersonDetails
            p={{ ...m, company: null, position: null }}
            tr={tr}
            privateKeys={new Set(m.privateFields)}
            empty={self ? tr("Trag deine Kontaktdaten in den Einstellungen ein.") : tr("Noch keine Kontaktdaten hinterlegt.")}
          />
        </Card>

        <Card>
          <CardHeader title={self ? tr("Meine nächsten Termine") : tr("Gemeinsame Termine")} icon={<CalendarDays className="size-4 text-accent" />} />
          {events.length === 0 ? (
            <EmptyState title={tr("Keine kommenden Termine")} />
          ) : (
            <ul className="divide-y divide-border">
              {events.map((e) => (
                <li key={e.key}>
                  <Link href={`/kalender/${e.id}?zurueck=${encodeURIComponent(`/kontakte/team/${m.id}`)}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                    <span className="w-28 shrink-0 text-sm text-muted">
                      {tr.relativeDay(e.start)}
                      {!e.allDay && `, ${tr.fmt(e.start, "HH:mm")}`}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{e.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {todos && (
          <Card>
            <CardHeader title={tr("Offene Aufgaben von {v0}", { v0: firstNameOf(m) })} icon={<CheckSquare className="size-4 text-accent" />} />
            {todos.length === 0 ? (
              <EmptyState title={tr("Keine offenen Aufgaben")} />
            ) : (
              <ul className="divide-y divide-border">
                {todos.map((t) => {
                  const overdue = !!t.dueDate && isBefore(t.dueDate, today);
                  return (
                    <li key={t.id}>
                      <Link href={`/aufgaben/${t.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{t.title}</span>
                          <span className="block truncate text-xs text-muted">
                            {t.list.name} · {tr(statusLabel[t.status])}
                          </span>
                        </span>
                        {t.dueDate && (
                          <span className={cn("shrink-0 text-xs", overdue ? "text-danger" : "text-muted")}>
                            {tr.relativeDay(t.dueDate)}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>
    </DetailShell>
  );
}
