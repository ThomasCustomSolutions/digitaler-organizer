import { getT } from "@/server/i18n";
import Link from "next/link";
import { Building2, Plus, Star, Users } from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSee } from "@/server/access";
import { favoriteInclude, isFavorite } from "@/server/favorites";
import { Badge, buttonClass, Card, EmptyState, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/user-menu";
import { searchTeam } from "@/server/team";
import { comparePersons, personSummary } from "@/lib/person";
import { ContactButtons } from "@/components/contact-buttons";
import { cleanParams, condsOf, filterQuery, matchesFilter, parseFilters } from "@/lib/contact-filters";
import { ContactFilterBar } from "./filter-bar";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Kontakte") };
}

export default async function ContactsPage({ searchParams }: PageProps<"/kontakte">) {
  const tr = await getT();
  const user = await requirePermission("kontakte.sehen");
  const sp = await searchParams;
  const params = cleanParams(sp);
  const query = params.q ?? "";
  // Ansicht: alle, Favoriten, nur Team (Nutzer der App) oder nur eigene/geteilte Kontakte
  const view = params.ansicht === "team" || params.ansicht === "kontakte" || params.ansicht === "favoriten" ? params.ansicht : "alle";
  // Eigene Bedingungen aus dem Filterbaukasten (z. B. „Vorname ist genau Kurt“)
  const conds = condsOf(params);
  const filtered = conds.length > 0;

  // Suche: jedes Wort muss in mindestens einem Feld vorkommen (Groß-/Kleinschreibung egal)
  const terms = query.split(/\s+/).filter(Boolean).slice(0, 5);
  const fields = ["firstName", "lastName", "company", "position", "email", "phone", "mobile", "street", "postalCode", "city", "notes"] as const;
  const me = await db.user.findUnique({ where: { id: user.id }, select: { favoriteTeam: true, contactFilters: true } });
  const favTeam = new Set(me?.favoriteTeam ?? []);
  const saved = parseFilters(me?.contactFilters);
  // Favoriten zuerst, sonst alphabetisch nach Nachname, dann Vorname
  const allTeam = await searchTeam(user, terms);
  const team = (view === "kontakte" ? [] : allTeam)
    .filter((m) => view !== "favoriten" || favTeam.has(m.id))
    .filter((m) => matchesFilter(m, conds, params.m))
    .sort((a, b) => Number(favTeam.has(b.id)) - Number(favTeam.has(a.id)) || comparePersons(a, b));
  const allContacts = await db.contact.findMany({
    where: {
      AND: [
        canSee(user, "kontakte"),
        ...terms.map((t) => ({
          OR: fields.map((f) => ({ [f]: { contains: t, mode: "insensitive" as const } })),
        })),
      ],
    },
    include: { owner: { select: { name: true } }, ...favoriteInclude(user.id) },
  });
  const contacts =
    view === "team"
      ? []
      : allContacts
          // Favoriten sind persönlich: nur die eigenen Markierungen zählen
          .map((c) => ({ ...c, favorite: isFavorite(c) }))
          .filter((c) => (view !== "favoriten" || c.favorite) && matchesFilter(c, conds, params.m));
  // Vorschläge für das Wertefeld im Filterbaukasten (aus allen sichtbaren Einträgen)
  const distinct = (vals: (string | null | undefined)[]) =>
    [...new Map(vals.filter((v): v is string => !!v?.trim()).map((v) => [v.trim().toLowerCase(), v.trim()])).values()]
      .sort((a, b) => a.localeCompare(b, "de"))
      .slice(0, 150);
  const people = [...allContacts, ...allTeam];
  const suggestions = Object.fromEntries(
    (["firstName", "lastName", "company", "position", "postalCode", "city"] as const).map((k) => [k, distinct(people.map((p) => p[k]))]),
  );
  // Sortierung in JS statt in der Datenbank, damit Umlaute und Groß-/Kleinschreibung stimmen
  contacts.sort((a, b) => Number(b.favorite) - Number(a.favorite) || comparePersons(a, b));

  return (
    <>
      <PageHeader
        title={tr("Kontakte")}
        description={`${tr("Team und eigene Kontakte")} · ${team.length + contacts.length} ${team.length + contacts.length === 1 ? tr("Eintrag") : tr("Einträge")}${query ? tr(" für „{query}“", { query }) : ""}`}
        primary={
          can(user, "kontakte.anlegen") && (
            <Link href="/kontakte/neu" className={buttonClass()}>
              <Plus className="size-4" /> {tr("Neuer Kontakt")}</Link>
          )
        }
      />


      <ContactFilterBar key={filterQuery(params)} params={params} saved={saved} suggestions={suggestions} />

      {team.length > 0 && (
        <Card className="mb-5">
          <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 font-semibold">
            <Building2 className="size-4 text-accent" /> {tr("Team")}<span className="text-sm font-normal text-muted">{tr("· alle Nutzer der App")}</span>
          </h2>
          <ul className="divide-y divide-border">
            {team.map((m) => (
              <li key={m.id} className="flex items-center hover:bg-surface-2">
                <Link prefetch={false} href={`/kontakte/team/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-3 pl-4 sm:pr-4">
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
                <ContactButtons email={m.id === user.id ? null : m.email} phone={m.id === user.id ? null : m.phone} mobile={m.id === user.id ? null : m.mobile} size="sm" className="pr-3 sm:pr-4" />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {view !== "team" && <Card>
        {contacts.length === 0 ? (
          <EmptyState
            icon={<Users className="size-8" />}
            title={query || filtered || view === "favoriten" ? tr("Nichts gefunden") : tr("Noch keine Kontakte")}
            text={
              view === "favoriten" && !query && !filtered
                ? tr("Markiere Kontakte mit dem Stern als Favorit, dann erscheinen sie hier.")
                : query || filtered
                  ? tr("Versuche einen anderen Suchbegriff oder Filter.")
                  : tr("Lege deinen ersten Kontakt an.")
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {contacts.map((c) => {
              const name = [c.firstName, c.lastName].filter(Boolean).join(" ");
              return (
                <li key={c.id} className="flex items-center hover:bg-surface-2">
                  <Link prefetch={false} href={`/kontakte/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-3 pl-4 sm:pr-4">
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
                  <ContactButtons email={c.email} phone={c.phone} mobile={c.mobile} size="sm" className="pr-3 sm:pr-4" />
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
