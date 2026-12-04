import Link from "next/link";
import { Plus, Search, Star, Users } from "lucide-react";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSee } from "@/server/access";
import { Badge, buttonClass, Card, EmptyState, Input, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/user-menu";

export const metadata = { title: "Kontakte" };

export default async function ContactsPage({ searchParams }: PageProps<"/kontakte">) {
  const user = await requirePermission("kontakte.sehen");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";

  // Suche: jedes Wort muss in mindestens einem Feld vorkommen (Groß-/Kleinschreibung egal)
  const terms = query.split(/\s+/).filter(Boolean).slice(0, 5);
  const fields = ["firstName", "lastName", "company", "email", "phone", "mobile", "city", "notes"] as const;
  const contacts = await db.contact.findMany({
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
        description={`${contacts.length} ${contacts.length === 1 ? "Kontakt" : "Kontakte"}${query ? ` für „${query}“` : ""}`}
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
          placeholder="Name, Firma, E-Mail, Telefon oder Ort suchen …"
          className="pl-9"
          aria-label="Kontakte suchen"
        />
      </form>

      <Card>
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
      </Card>
    </>
  );
}
