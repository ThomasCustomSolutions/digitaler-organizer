import { getT } from "@/server/i18n";
import Link from "next/link";
import { Building2, Plus, Star, Users } from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSee } from "@/server/access";
import { Badge, buttonClass, Card, EmptyState, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/user-menu";
import { searchTeam } from "@/server/team";
import { comparePersons, personSummary } from "@/lib/person";
import { cn } from "@/components/ui";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Kontakte") };
}

export default async function ContactsPage({ searchParams }: PageProps<"/kontakte">) {
  const tr = await getT();
  const user = await requirePermission("kontakte.sehen");
  const { q, ansicht } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  // Ansicht: alle, nur Team (Nutzer der App) oder nur eigene/geteilte Kontakte
  const view = ansicht === "team" || ansicht === "kontakte" ? ansicht : "alle";

  // Suche: jedes Wort muss in mindestens einem Feld vorkommen (Groß-/Kleinschreibung egal)
  const terms = query.split(/\s+/).filter(Boolean).slice(0, 5);
  const fields = ["firstName", "lastName", "company", "position", "email", "phone", "mobile", "street", "postalCode", "city", "notes"] as const;
  const me = await db.user.findUnique({ where: { id: user.id }, select: { favoriteTeam: true } });
  const favTeam = new Set(me?.favoriteTeam ?? []);
  // Favoriten zuerst, sonst alphabetisch nach Nachname, dann Vorname
  const team = (view === "kontakte" ? [] : await searchTeam(user, terms)).sort(
    (a, b) => Number(favTeam.has(b.id)) - Number(favTeam.has(a.id)) || comparePersons(a, b),
  );
  const contacts = view === "team" ? [] : await db.contact.findMany({
    where: {
      AND: [
        canSee(user, "kontakte"),
        ...terms.map((t) => ({
          OR: fields.map((f) => ({ [f]: { contains: t, mode: "insensitive" as const } })),
        })),
      ],
    },
    include: { owner: { select: { name: true } } },
  });
  // Sortierung in JS statt in der Datenbank, damit Umlaute und Groß-/Kleinschreibung stimmen
  contacts.sort((a, b) => Number(b.favorite) - Number(a.favorite) || comparePersons(a, b));

  return (
    <>
      <PageHeader
        title={tr("Kontakte")}
        description={`${team.length + contacts.length} ${team.length + contacts.length === 1 ? tr("Eintrag") : tr("Einträge")}${query ? tr(" für „{query}“", { query }) : ""}`}
        primary={
          can(user, "kontakte.anlegen") && (
            <Link href="/kontakte/neu" className={buttonClass()}>
              <Plus className="size-4" /> {tr("Neuer Kontakt")}</Link>
          )
        }
      />


      <div className="mb-5 flex gap-2">
        {(
          [
            ["alle", tr("Alle")],
            ["team", tr("Team")],
            ["kontakte", tr("Kontakte")],
          ] as const
        ).map(([key, label]) => {
          const params = new URLSearchParams();
          if (query) params.set("q", query);
          if (key !== "alle") params.set("ansicht", key);
          const qs = params.toString();
          return (
            <Link
              key={key}
              href={`/kontakte${qs ? `?${qs}` : ""}`}
              className={cn(
                "rounded-full px-3 py-1 text-sm font-medium",
                view === key ? "bg-accent text-accent-text" : "bg-surface-2 text-muted hover:text-text",
              )}
            >
              {label}
            </Link>
          );
        })}
      </div>

      {team.length > 0 && (
        <Card className="mb-5">
          <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 font-semibold">
            <Building2 className="size-4 text-accent" /> {tr("Team")}<span className="text-sm font-normal text-muted">{tr("· alle Nutzer der App")}</span>
          </h2>
          <ul className="divide-y divide-border">
            {team.map((m) => (
              <li key={m.id}>
                <Link prefetch={false} href={`/kontakte/team/${m.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <Avatar name={m.name} className="size-10 text-sm" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      {m.name}
                      {m.id === user.id && <span className="font-normal text-muted"> {tr("(du)")}</span>}
                      {favTeam.has(m.id) && <Star className="size-3.5 fill-warning text-warning" />}
                    </p>
                    <p className="truncate text-sm text-muted">
                      {personSummary(m) || "—"}
                    </p>
                  </div>
                  <Badge tone="accent" className="hidden sm:inline-flex">{tr("Team")}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {view !== "team" && <Card>
        {contacts.length === 0 ? (
          <EmptyState
            icon={<Users className="size-8" />}
            title={query ? tr("Nichts gefunden") : tr("Noch keine Kontakte")}
            text={query ? tr("Versuche einen anderen Suchbegriff.") : tr("Lege deinen ersten Kontakt an.")}
          />
        ) : (
          <ul className="divide-y divide-border">
            {contacts.map((c) => {
              const name = [c.firstName, c.lastName].filter(Boolean).join(" ");
              return (
                <li key={c.id}>
                  <Link prefetch={false} href={`/kontakte/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                    <Avatar name={name} className="size-10 text-sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate font-medium">
                        {name}
                        {c.favorite && <Star className="size-3.5 fill-warning text-warning" />}
                      </p>
                      <p className="truncate text-sm text-muted">
                        {personSummary(c) || "—"}
                      </p>
                    </div>
                    {c.ownerId !== user.id && <Badge className="hidden sm:inline-flex">{tr("von {name}", { name: c.owner.name })}</Badge>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>}
      {view === "team" && team.length === 0 && (
        <Card>
          <EmptyState icon={<Users className="size-8" />} title={tr("Nichts gefunden")} text={tr("Versuche einen anderen Suchbegriff.")} />
        </Card>
      )}
    </>
  );
}
