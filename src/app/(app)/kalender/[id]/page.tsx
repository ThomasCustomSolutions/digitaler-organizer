import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { canSeeEvent, canShare, permissionOf } from "@/server/access";
import { listOtherUsers } from "@/server/users";
import { linkOptions, visibleLinks } from "@/server/event-links";
import { Badge, PageHeader } from "@/components/ui";
import { ShareDialog } from "@/components/share-dialog";
import { EventExport } from "@/components/event-export";
import { webCalendarLinks } from "@/server/ical";
import { fmt } from "@/lib/format";
import { EventForm } from "../event-form";
import { DetailShell } from "@/components/detail-shell";
import { deleteEvent, updateEvent } from "../actions";

export const metadata = { title: "Termin" };

export default async function EventPage({ params, searchParams }: PageProps<"/kalender/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  // Von der Übersicht geöffnet: Schließen führt dorthin zurück
  const fromDashboard = (await searchParams).zurueck === "uebersicht";
  const e = await db.event.findFirst({
    where: { AND: [{ id }, canSeeEvent(user)] },
    include: { shares: true, owner: { select: { name: true } } },
  });
  if (!e) notFound();

  const permission = permissionOf(e, user, "kalender");
  const share = canShare(e, user, "kalender");
  const otherUsers = share ? await listOtherUsers(e.ownerId) : [];
  const readOnly = permission === "read";
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const web = webCalendarLinks(e, `${proto}://${h.get("x-forwarded-host") ?? h.get("host")}`);
  const [linked, options] = await Promise.all([
    visibleLinks(user, e.id),
    readOnly ? { contacts: [], documents: [] } : linkOptions(user),
  ]);
  // Nur lesen: Bereiche ohne Verknüpfung ausblenden
  const section = (opts: typeof linked.contacts | null, sel: typeof linked.contacts) =>
    opts === null || (readOnly && sel.length === 0) ? null : { options: opts, selected: sel };

  const backHref = fromDashboard ? "/" : `/kalender?tag=${fmt(e.start, "yyyy-MM-dd")}`;

  return (
    <DetailShell backHref={backHref} className="max-w-2xl">
      <PageHeader
        title={permission === "read" ? "Termin" : "Termin bearbeiten"}
        action={
          <div className="flex items-center gap-2">
            {e.ownerId !== user.id && (
              <Badge>
                von {e.owner.name} · {permission === "read" ? "nur lesen" : "kann bearbeiten"}
              </Badge>
            )}
            <EventExport id={e.id} google={web.google} outlook={web.outlook} />
            {share && (
              <ShareDialog type="event" id={e.id} path={`/kalender/${e.id}`} users={otherUsers} shares={e.shares} />
            )}
            {permission === "owner" && (
              <>
                <form action={deleteEvent.bind(null, e.id, fromDashboard ? "/" : undefined)}>
                  <ConfirmButton
                    confirm="Diesen Termin löschen?"
                    variant="danger"
                    size="sm"
                    aria-label="Termin löschen"
                  >
                    <Trash2 className="size-4" />
                  </ConfirmButton>
                </form>
              </>
            )}
          </div>
        }
      />
      <EventForm
        action={updateEvent.bind(null, e.id)}
        readOnly={readOnly}
        links={{
          contacts: section(options.contacts, linked.contacts),
          documents: section(options.documents, linked.documents),
        }}
        cancelHref={backHref}
        backTo={fromDashboard ? "/" : undefined}
        values={{
          title: e.title,
          description: e.description ?? "",
          location: e.location ?? "",
          allDay: e.allDay,
          startDate: fmt(e.start, "yyyy-MM-dd"),
          startTime: fmt(e.start, "HH:mm"),
          endDate: fmt(e.end, "yyyy-MM-dd"),
          endTime: fmt(e.end, "HH:mm"),
          reminder: e.reminderMinutes === null ? "" : String(e.reminderMinutes),
          isPublic: e.isPublic,
          recurrence: e.recurrence ?? "",
          recurrenceUntil: e.recurrenceUntil ? fmt(e.recurrenceUntil, "yyyy-MM-dd") : "",
        }}
      />
    </DetailShell>
  );
}
