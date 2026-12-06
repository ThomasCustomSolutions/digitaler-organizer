import { personSummary } from "@/lib/person";
import { getT } from "@/server/i18n";
import Link from "next/link";
import { ContactButtons } from "@/components/contact-buttons";
import { CalendarDays, CheckSquare, FileText, Repeat, UserRound, Users } from "lucide-react";
import { SEARCH_AREAS, type SearchArea } from "@/lib/search-areas";
import { requireUser } from "@/lib/session";
import { searchAll } from "@/server/search";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { recurrenceLabel } from "@/lib/recurrence";
import type { ReactNode } from "react";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Suche") };
}

const STATUS = { OFFEN: "Offen", IN_ARBEIT: "In Arbeit", ERLEDIGT: "Erledigt" } as const;

export default async function SearchPage({ searchParams }: PageProps<"/suche">) {
  const tr = await getT();
  const user = await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 200) : "";
  const area = typeof sp.bereich === "string" && sp.bereich in SEARCH_AREAS ? (sp.bereich as SearchArea) : null;
  const global = !area || "global" in sp;
  const found = await searchAll(user, q);
  // Nur im Bereich: andere Bereiche leeren. Global: alles, aktueller Bereich zuerst.
  const r = found && {
    ...found,
    ...(!global && {
      events: area === "kalender" ? found.events : [],
      todos: area === "aufgaben" ? found.todos : [],
      contacts: area === "kontakte" ? found.contacts : [],
      team: area === "kontakte" ? found.team : [],
      documents: area === "dokumente" ? found.documents : [],
    }),
  };
  const total = r ? r.events.length + r.todos.length + r.contacts.length + r.team.length + r.documents.length : 0;
  const toggle = new URLSearchParams({ q, ...(area && { bereich: area }), ...(!global && { global: "1" }) });

  const sections: [SearchArea, ReactNode][] = r
    ? [
        [
          "kalender",
          <Section key="e" title={tr("Termine")} icon={<CalendarDays className="size-4 text-accent" />} count={r.events.length}>
            {r.events.map((e) => (
              <Row key={e.id} href={`/kalender/${e.id}`} title={e.title}>
                {tr.fmt(e.start, e.allDay ? "EEE, d. MMM yyyy" : "EEE, d. MMM yyyy, HH:mm 'Uhr'")}
                {e.location && ` · ${e.location}`}
                {e.recurrence && (
                  <span className="ml-1 inline-flex items-center gap-0.5">
                    · <Repeat className="size-3" /> {recurrenceLabel(e.recurrence, undefined, tr)}
                  </span>
                )}
              </Row>
            ))}
          </Section>,
        ],
        [
          "aufgaben",
          <Section key="t" title={tr("Aufgaben")} icon={<CheckSquare className="size-4 text-accent" />} count={r.todos.length}>
            {r.todos.map((t) => (
              <Row key={t.id} href={`/aufgaben/${t.id}`} title={t.title} badge={tr(STATUS[t.status])}>
                {t.list.name}
                {t.dueDate && tr(" · fällig {v0}", { v0: tr.fmt(t.dueDate, "d. MMM yyyy") })}
              </Row>
            ))}
          </Section>,
        ],
        [
          "kontakte",
          <Section key="m" title={tr("Team")} icon={<Users className="size-4 text-accent" />} count={r.team.length}>
            {r.team.map((m) => (
              <Row key={m.id} href={`/kontakte/team/${m.id}`} title={m.name} actions={m.id !== user.id && <ContactButtons email={m.email} phone={m.phone} mobile={m.mobile} size="sm" />}>
                {personSummary(m) || tr("Teammitglied")}
              </Row>
            ))}
          </Section>,
        ],
        [
          "kontakte",
          <Section key="c" title={tr("Kontakte")} icon={<UserRound className="size-4 text-accent" />} count={r.contacts.length}>
            {r.contacts.map((c) => (
              <Row key={c.id} href={`/kontakte/${c.id}`} title={`${c.firstName} ${c.lastName}`.trim()} actions={<ContactButtons email={c.email} phone={c.phone} mobile={c.mobile} size="sm" />}>
                {[c.company, c.email, c.mobile ?? c.phone, c.city].filter(Boolean).join(" · ")}
              </Row>
            ))}
          </Section>,
        ],
        [
          "dokumente",
          <Section key="d" title={tr("Dokumente")} icon={<FileText className="size-4 text-accent" />} count={r.documents.length}>
            {r.documents.map((d) => (
              <Row key={d.id} href={`/dokumente/${d.id}`} title={d.name}>
                {d.isTemplate ? tr("Vorlage") : d.forAll ? tr("Für alle") : d.folder?.name || tr("Meine Dokumente")}
                {d.tags.length > 0 && ` · ${d.tags.map((t) => `#${t}`).join(" ")}`}
              </Row>
            ))}
          </Section>,
        ],
      ]
    : [];
  // stabile Sortierung: aktueller Bereich nach oben
  const ordered = [...sections.filter(([a]) => a === area), ...sections.filter(([a]) => a !== area)];

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={tr("Suche")}
        description={r ? tr("{total} Treffer für „{q}“", { total, q }) : tr("Suchbegriff oben eingeben")}
      />
      {area && (
        <p className="-mt-3 mb-5 flex flex-wrap items-center gap-2 text-sm text-muted">
          {global ? (
            <>{tr("Alle Bereiche, Treffer aus {area} zuerst.", { area: tr(SEARCH_AREAS[area]) })}</>
          ) : (
            <>{tr("Nur in {area}.", { area: tr(SEARCH_AREAS[area]) })}</>
          )}
          <Link href={`/suche?${toggle}`} className="text-accent hover:underline">
            {global ? tr("Nur in {v0} suchen", { v0: tr(SEARCH_AREAS[area]) }) : tr("Überall suchen")}
          </Link>
        </p>
      )}

      {r && total === 0 && <EmptyState title={tr("Nichts gefunden")} text={tr("Versuche einen anderen oder kürzeren Begriff.")} />}

      {r && <div className="grid grid-cols-1 gap-5">{ordered.map(([, node]) => node)}</div>}
    </div>
  );
}

function Section({
  title,
  icon,
  count,
  children,
}: {
  title: string;
  icon: ReactNode;
  count: number;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <Card>
      <CardHeader title={`${title} (${count})`} icon={icon} />
      <ul className="divide-y divide-border">{children}</ul>
    </Card>
  );
}

function Row({ href, title, badge, children, actions }: { href: string; title: string; badge?: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <li className="flex items-center hover:bg-surface-2">
      <Link prefetch={false} href={href} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-4">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{title}</p>
          {children && <p className="truncate text-xs text-muted">{children}</p>}
        </div>
        {badge && <Badge>{badge}</Badge>}
      </Link>
      {actions && <div className="pr-4">{actions}</div>}
    </li>
  );
}
