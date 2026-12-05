import Link from "next/link";
import { Building2, Plus, Search, Star, Users } from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSee } from "@/server/access";
import { Badge, buttonClass, Card, EmptyState, Input, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/user-menu";
import { searchTeam } from "@/server/team";
import { cn } from "@/components/ui";

export const metadata = { title: "Kontakte" };

export default async function ContactsPage({ searchParams }: PageProps<"/kontakte">) {
  const user = await requirePermission("kontakte.sehen");
  const { q, ansicht } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  // Ansicht: alle, nur Team (Nutzer der App) oder nur eigene/geteilte Kontakte
  const view = ansicht === "team" || ansicht === "kontakte" ? ansicht : "alle";

  // Suche: jedes Wort muss in mindestens einem Feld vorkommen (Groß-/Kleinschreibung egal)
  const terms = query.split(/\s+/).filter(Boolean).slice(0, 5);
  const fields = ["firstName", "lastName", "company", "email", "phone", "mobile", "city", "notes"] as const;
  const me = await db.user.findUnique({ where: { id: user.id }, select: { favoriteTeam: true } });
  const favTeam = new Set(me?.favoriteTeam ?? []);
  // Favoriten zuerst, sonst alphabetisch (searchTeam sortiert schon nach Name)
  const team = (view === "kontakte" ? [] : await searchTeam(terms)).sort(
    (a, b) => Number(favTeam.has(b.id)) - Number(favTeam.has(a.id)),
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
    orderBy: [{ favorite: "desc" }, { lastName: "asc" }, { firstName: "asc" }],
  });

  return (
    <>
      <PageHeader
        title="Kontakte"
        description={`${team.length + contacts.length} ${team.length + contacts.length === 1 ? "Eintrag" : "Einträge"}${query ? ` für „${query}“` : ""}`}
        action={
          can(user, "kontakte.anlegen") && (
            <Link href="/kontakte/neu" className={buttonClass()}>
              <Plus className="size-4" /> Neuer Kontakt
            </Link>
          )
        }
      />

      <form className="relative mb-5" role="search">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Name, Firma, Funktion, E-Mail, Telefon oder Ort suchen …"
          className="pl-9"
          aria-label="Kontakte suchen"
        />
        {view !== "alle" && <input type="hidden" name="ansicht" value={view} />}
      </form>

      <div className="mb-5 flex gap-2">
        {(
          [
            ["alle", "Alle"],
            ["team", "Team"],
            ["kontakte", "Kontakte"],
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
            <Building2 className="size-4 text-accent" /> Team
            <span className="text-sm font-normal text-muted">· alle Nutzer der App</span>
          </h2>
          <ul className="divide-y divide-border">
            {team.map((m) => (
              <li key={m.id}>
                <Link href={`/kontakte/team/${m.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <Avatar name={m.name} className="size-10 text-sm" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      {m.name}
                      {m.id === user.id && <span className="font-normal text-muted"> (du)</span>}
                      {favTeam.has(m.id) && <Star className="size-3.5 fill-warning text-warning" />}
                    </p>
                    <p className="truncate text-sm text-muted">
                      {[m.position, m.email, m.mobile ?? m.phone].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </div>
                  <Badge tone="accent" className="hidden sm:inline-flex">Team</Badge>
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
            title={query ? "Nichts gefunden" : "Noch keine Kontakte"}
            text={query ? "Versuche einen anderen Suchbegriff." : "Lege deinen ersten Kontakt an."}
          />
        ) : (
          <ul className="divide-y divide-border">
            {contacts.map((c) => {
              const name = [c.firstName, c.lastName].filter(Boolean).join(" ");
              return (
                <li key={c.id}>
                  <Link href={`/kontakte/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                    <Avatar name={name} className="size-10 text-sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate font-medium">
                        {name}
                        {c.favorite && <Star className="size-3.5 fill-warning text-warning" />}
                      </p>
                      <p className="truncate text-sm text-muted">
                        {[c.company, c.email, c.mobile ?? c.phone].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
                    {c.ownerId !== user.id && <Badge className="hidden sm:inline-flex">von {c.owner.name}</Badge>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>}
      {view === "team" && team.length === 0 && (
        <Card>
          <EmptyState icon={<Users className="size-8" />} title="Nichts gefunden" text="Versuche einen anderen Suchbegriff." />
        </Card>
      )}
    </>
  );
}
