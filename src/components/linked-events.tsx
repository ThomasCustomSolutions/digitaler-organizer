import { getT } from "@/server/i18n";
import Link from "next/link";
import { CalendarDays, Plus, Repeat } from "lucide-react";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { canSeeEvent } from "@/server/access";
import { recurrenceLabel } from "@/lib/recurrence";
import { buttonClass, Card, CardHeader, EmptyState } from "@/components/ui";

/** Termine, mit denen ein Kontakt oder Dokument verknüpft ist (nur die für den Nutzer sichtbaren). */
export async function LinkedEvents({
  user,
  link,
  newHref,
}: {
  user: Actor;
  link: { contacts: { some: { id: string } } } | { documents: { some: { id: string } } };
  newHref: string;
}) {
  const tr = await getT();
  const events = await db.event.findMany({
    where: { AND: [canSeeEvent(user), link] },
    orderBy: { start: "desc" },
    take: 20,
  });
  const now = new Date();
  // Kommende zuerst (aufsteigend), danach vergangene (neueste zuerst)
  const upcoming = events.filter((e) => e.end >= now || e.recurrence).reverse();
  const past = events.filter((e) => e.end < now && !e.recurrence);
  const list = [...upcoming, ...past];
  return (
    <Card>
      <CardHeader
        title={tr("Termine")}
        icon={<CalendarDays className="size-4 text-accent" />}
        action={
          can(user, "kalender.anlegen") && (
            <Link href={newHref} className={buttonClass("ghost", "sm")}>
              <Plus className="size-4" /> {tr("Termin")}</Link>
          )
        }
      />
      {list.length === 0 ? (
        <EmptyState title={tr("Noch mit keinem Termin verknüpft")} />
      ) : (
        <ul className="divide-y divide-border">
          {list.map((e) => (
            <li key={e.id}>
              <Link prefetch={false} href={`/kalender/${e.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                <div className="min-w-0 flex-1">
                  <p className={e.end < now && !e.recurrence ? "truncate text-muted" : "truncate font-medium"}>
                    {e.title}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {tr.fmt(e.start, e.allDay ? "EEE, d. MMM yyyy" : "EEE, d. MMM yyyy, HH:mm 'Uhr'")}
                    {e.location && ` · ${e.location}`}
                  </p>
                </div>
                {e.recurrence && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted">
                    <Repeat className="size-3" /> {recurrenceLabel(e.recurrence, undefined, tr)}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
