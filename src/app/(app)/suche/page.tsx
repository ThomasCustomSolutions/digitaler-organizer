import Link from "next/link";
import { CalendarDays, CheckSquare, FileText, Repeat, Search, UserRound, Users } from "lucide-react";
import { requireUser } from "@/lib/session";
import { searchAll } from "@/server/search";
import { Badge, Card, CardHeader, EmptyState, Input, PageHeader } from "@/components/ui";
import { fmt } from "@/lib/format";
import { recurrenceLabel } from "@/lib/recurrence";
import type { ReactNode } from "react";

export const metadata = { title: "Suche" };

const STATUS = { OFFEN: "Offen", IN_ARBEIT: "In Arbeit", ERLEDIGT: "Erledigt" } as const;

export default async function SearchPage({ searchParams }: PageProps<"/suche">) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 200) : "";
  const r = await searchAll(user, q);
  const total = r ? r.events.length + r.todos.length + r.contacts.length + r.team.length + r.documents.length : 0;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Suche"
        description={r ? `${total} Treffer für „${q}“` : "Termine, Aufgaben, Kontakte und Dokumente durchsuchen"}
      />
      <form action="/suche" className="relative mb-6">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Wonach suchst du?"
          className="pl-9"
          aria-label="Suchbegriff"
          autoFocus={!q}
        />
      </form>

      {r && total === 0 && <EmptyState title="Nichts gefunden" text="Versuche einen anderen oder kürzeren Begriff." />}

      {r && (
        <div className="grid gap-5">
          <Section title="Termine" icon={<CalendarDays className="size-4 text-accent" />} count={r.events.length}>
            {r.events.map((e) => (
              <Row key={e.id} href={`/kalender/${e.id}`} title={e.title}>
                {fmt(e.start, e.allDay ? "EEE, d. MMM yyyy" : "EEE, d. MMM yyyy, HH:mm 'Uhr'")}
                {e.location && ` · ${e.location}`}
                {e.recurrence && (
                  <span className="ml-1 inline-flex items-center gap-0.5">
                    · <Repeat className="size-3" /> {recurrenceLabel(e.recurrence)}
                  </span>
                )}
              </Row>
            ))}
          </Section>
          <Section title="Aufgaben" icon={<CheckSquare className="size-4 text-accent" />} count={r.todos.length}>
            {r.todos.map((t) => (
              <Row key={t.id} href={`/aufgaben/${t.id}`} title={t.title} badge={STATUS[t.status]}>
                {t.list.name}
                {t.dueDate && ` · fällig ${fmt(t.dueDate, "d. MMM yyyy")}`}
              </Row>
            ))}
          </Section>
          <Section title="Team" icon={<Users className="size-4 text-accent" />} count={r.team.length}>
            {r.team.map((m) => (
              <Row key={m.id} href={`/kontakte/team/${m.id}`} title={m.name}>
                {[m.position, m.email, m.mobile ?? m.phone].filter(Boolean).join(" · ") || "Teammitglied"}
              </Row>
            ))}
          </Section>
          <Section title="Kontakte" icon={<UserRound className="size-4 text-accent" />} count={r.contacts.length}>
            {r.contacts.map((c) => (
              <Row key={c.id} href={`/kontakte/${c.id}`} title={`${c.firstName} ${c.lastName}`.trim()}>
                {[c.company, c.email, c.mobile ?? c.phone, c.city].filter(Boolean).join(" · ")}
              </Row>
            ))}
          </Section>
          <Section title="Dokumente" icon={<FileText className="size-4 text-accent" />} count={r.documents.length}>
            {r.documents.map((d) => (
              <Row key={d.id} href={`/dokumente/${d.id}`} title={d.name}>
                {d.isTemplate ? "Vorlage" : d.folder || "Ohne Ordner"}
                {d.tags.length > 0 && ` · ${d.tags.map((t) => `#${t}`).join(" ")}`}
              </Row>
            ))}
          </Section>
        </div>
      )}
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

function Row({ href, title, badge, children }: { href: string; title: string; badge?: string; children?: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{title}</p>
          {children && <p className="truncate text-xs text-muted">{children}</p>}
        </div>
        {badge && <Badge>{badge}</Badge>}
      </Link>
    </li>
  );
}
