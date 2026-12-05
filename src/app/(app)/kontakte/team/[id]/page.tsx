import { getT } from "@/server/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isBefore, startOfToday } from "date-fns";
import { Briefcase, Star, CalendarDays, CheckSquare, Mail, Pencil, Phone, Smartphone } from "lucide-react";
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

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Team") };
}

/** Ein Nutzer der App als Kontakt, mit gemeinsamen Terminen und zugewiesenen Aufgaben. */
export default async function TeamMemberPage({ params }: PageProps<"/kontakte/team/[id]">) {
  const tr = await getT();
  const user = await requirePermission("kontakte.sehen");
  const { id } = await params;
  const m = await getTeamMember(id);
  if (!m) notFound();
  const self = m.id === user.id;
  const now = new Date();

  const horizon = addDays(now, 90);
  const [eventsRaw, todos] = await Promise.all([
    // Kommende Termine, die ich sehen darf und an denen die Person beteiligt ist
    db.event.findMany({
      where: {
        AND: [
          canSeeEvent(user),
          overlapsRange(now, horizon),
          { OR: [{ ownerId: m.id }, { shares: { some: { userId: m.id } } }] },
        ],
      },
    }),
    // Offene Aufgaben der Person aus Listen, die ich sehen darf
    can(user, "aufgaben.sehen")
      ? db.todo.findMany({
          where: { assigneeId: m.id, status: { not: "ERLEDIGT" }, list: canSee(user, "aufgaben") },
          include: { list: { select: { name: true } } },
          orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }],
          take: 8,
        })
      : Promise.resolve(null),
  ]);

  const events = expandEvents(eventsRaw, now, horizon)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, 5);

  const rows = [
    m.position && { icon: Briefcase, label: tr("Funktion"), value: m.position, href: undefined },
    m.email && { icon: Mail, label: tr("E-Mail"), value: m.email, href: `mailto:${m.email}` },
    m.mobile && { icon: Smartphone, label: tr("Mobil"), value: m.mobile, href: `tel:${m.mobile}` },
    m.phone && { icon: Phone, label: tr("Telefon"), value: m.phone, href: `tel:${m.phone}` },
  ].filter(Boolean) as { icon: typeof Mail; label: string; value: string; href?: string }[];

  const today = startOfToday();
  const me = await db.user.findUnique({ where: { id: user.id }, select: { favoriteTeam: true } });
  const favorite = me?.favoriteTeam.includes(m.id) ?? false;

  return (
    <div className="max-w-2xl">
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
              <div className="mt-1 flex gap-2">
                <Badge tone="accent">{tr("Team")}</Badge>
                <Badge>{tr(ROLE_LABELS[m.role] ?? m.role)}</Badge>
              </div>
            </div>
          </div>
          <dl className="flex flex-col gap-3">
            {rows.map(({ icon: Icon, label, value, href }) => (
              <div key={label} className="flex items-start gap-3">
                <Icon className="mt-0.5 size-4 shrink-0 text-muted" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="break-words">
                    {href ? (
                      <a href={href} className="text-accent hover:underline">
                        {value}
                      </a>
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              </div>
            ))}
            {rows.length === 0 && (
              <p className="text-sm text-muted">
                {self ? tr("Trag Funktion und Telefonnummern in den Einstellungen ein.") : tr("Noch keine Kontaktdaten hinterlegt.")}
              </p>
            )}
          </dl>
        </Card>

        <Card>
          <CardHeader title={tr("Gemeinsame Termine")} icon={<CalendarDays className="size-4 text-accent" />} />
          {events.length === 0 ? (
            <EmptyState title={tr("Keine kommenden Termine")} />
          ) : (
            <ul className="divide-y divide-border">
              {events.map((e) => (
                <li key={e.key}>
                  <Link href={`/kalender/${e.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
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
            <CardHeader title={tr("Offene Aufgaben von {v0}", { v0: m.name.split(" ")[0] })} icon={<CheckSquare className="size-4 text-accent" />} />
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
    </div>
  );
}
