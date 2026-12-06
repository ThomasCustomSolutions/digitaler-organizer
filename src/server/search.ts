import "server-only";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { canSee, canSeeEvent, canSeeDocument } from "@/server/access";
import { searchTeam } from "@/server/team";

const ci = (t: string) => ({ contains: t, mode: "insensitive" as const });
/** Jedes Suchwort muss in mindestens einem der Felder vorkommen. */
const allTerms = (terms: string[], fields: readonly string[]) =>
  terms.map((t) => ({ OR: fields.map((f) => ({ [f]: ci(t) })) }));

export const splitTerms = (q: string) => q.trim().split(/\s+/).filter(Boolean).slice(0, 5);

/** Globale Suche über alle Bereiche, auf die der Nutzer Zugriff hat. */
export async function searchAll(user: Actor, q: string, take = 20) {
  const terms = splitTerms(q);
  if (terms.length === 0) return null;
  const [events, todos, contacts, team, documents] = await Promise.all([
    db.event.findMany({
      where: { AND: [canSeeEvent(user), ...allTerms(terms, ["title", "location", "description"])] },
      orderBy: { start: "desc" },
      take,
    }),
    can(user, "aufgaben.sehen")
      ? db.todo.findMany({
          where: { AND: [{ list: canSee(user, "aufgaben") }, ...allTerms(terms, ["title", "notes"])] },
          include: { list: { select: { name: true } } },
          orderBy: [{ status: "asc" }, { dueDate: { sort: "asc", nulls: "last" } }],
          take,
        })
      : [],
    can(user, "kontakte.sehen")
      ? db.contact.findMany({
          where: {
            AND: [
              canSee(user, "kontakte"),
              ...allTerms(terms, ["firstName", "lastName", "company", "position", "email", "phone", "mobile", "street", "postalCode", "city", "notes"]),
            ],
          },
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
          take,
        })
      : [],
    can(user, "kontakte.sehen") ? searchTeam(user, terms).then((r) => r.slice(0, take)) : [],
    can(user, "dokumente.sehen")
      ? db.document.findMany({
          where: {
            AND: [
              canSeeDocument(user),
              ...terms.map((t) => ({
                OR: [{ name: ci(t) }, { description: ci(t) }, { folder: { name: ci(t) } }, { tags: { has: t.toLowerCase() } }],
              })),
            ],
          },
          include: { folder: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take,
        })
      : [],
  ]);
  return { events, todos, contacts, team, documents };
}
