import { getT } from "@/server/i18n";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/session";
import { EyeOff, Eye, Video } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { canSeeEvent, canShare, permissionOf } from "@/server/access";
import { listOtherUsers } from "@/server/users";
import { linkOptions, visibleLinks } from "@/server/event-links";
import { Badge, PageHeader } from "@/components/ui";
import { ShareDialog } from "@/components/share-dialog";
import { EventExport } from "@/components/event-export";
import { webCalendarLinks } from "@/server/ical";
import { EventForm } from "../event-form";
import { DetailShell } from "@/components/detail-shell";
import { deleteEvent, setEventHidden, updateEvent } from "../actions";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Termin") };
}

export default async function EventPage({ params, searchParams }: PageProps<"/kalender/[id]">) {
  const tr = await getT();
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
  const [linked, options, rooms, me] = await Promise.all([
    visibleLinks(user, e.id),
    readOnly ? { contacts: [], documents: [] } : linkOptions(user),
    db.room.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, capacity: true } }),
    db.user.findUnique({ where: { id: user.id }, select: { hiddenEvents: true } }),
  ]);
  const hidden = me?.hiddenEvents.includes(e.id) ?? false;
  // Nur lesen: Bereiche ohne Verknüpfung ausblenden
  const section = (opts: typeof linked.contacts | null, sel: typeof linked.contacts) =>
    opts === null || (readOnly && sel.length === 0) ? null : { options: opts, selected: sel };

  const backHref = fromDashboard ? "/" : `/kalender?tag=${tr.fmt(e.start, "yyyy-MM-dd")}`;

  return (
    <DetailShell backHref={backHref} className="max-w-2xl">
      <PageHeader
        title={permission === "read" ? tr("Termin") : tr("Termin bearbeiten")}
        action={
          <div className="flex items-center gap-2">
            {e.ownerId !== user.id && (
              <Badge>
                {tr("von {name}", { name: e.owner.name })} · {permission === "read" ? tr("nur lesen") : tr("kann bearbeiten")}
              </Badge>
            )}
            {e.meetingUrl && (
              <a href={e.meetingUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "sm")}>
                <Video className="size-4" /> {tr("Beitreten")}</a>
            )}
            <form action={setEventHidden.bind(null, e.id, !hidden, hidden ? `/kalender/${e.id}` : backHref)}>
              <button
                type="submit"
                className={buttonClass("ghost", "sm")}
                title={hidden ? tr("Wieder im Kalender anzeigen") : tr("Für mich im Kalender ausblenden")}
                aria-label={hidden ? tr("Einblenden") : tr("Ausblenden")}
              >
                {hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
              </button>
            </form>
            <EventExport id={e.id} google={web.google} outlook={web.outlook} />
            {share && (
              <ShareDialog type="event" id={e.id} path={`/kalender/${e.id}`} users={otherUsers} shares={e.shares} />
            )}
            {permission === "owner" && (
              <>
                <form action={deleteEvent.bind(null, e.id, fromDashboard ? "/" : undefined)}>
                  <ConfirmButton
                    confirm={tr("Diesen Termin löschen?")}
                    variant="danger"
                    size="sm"
                    aria-label={tr("Termin löschen")}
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
          documents: (() => {
            const sec = section(options.documents, linked.documents);
            return sec || linked.lockedDocuments.length
              ? { options: sec?.options ?? [], selected: sec?.selected ?? [], locked: linked.lockedDocuments }
              : null;
          })(),
          canCreateContact: can(user, "kontakte.anlegen"),
          canUploadDocument: can(user, "dokumente.anlegen"),
        }}
        rooms={rooms}
        eventId={e.id}
        cancelHref={backHref}
        backTo={fromDashboard ? "/" : undefined}
        values={{
          title: e.title,
          description: e.description ?? "",
          location: e.location ?? "",
          allDay: e.allDay,
          startDate: tr.fmt(e.start, "yyyy-MM-dd"),
          startTime: tr.fmt(e.start, "HH:mm"),
          endDate: tr.fmt(e.end, "yyyy-MM-dd"),
          endTime: tr.fmt(e.end, "HH:mm"),
          reminder: e.reminderMinutes === null ? "" : String(e.reminderMinutes),
          isPublic: e.isPublic,
          recurrence: e.recurrence ?? "",
          recurrenceUntil: e.recurrenceUntil ? tr.fmt(e.recurrenceUntil, "yyyy-MM-dd") : "",
          category: e.category ?? "",
          meetingUrl: e.meetingUrl ?? "",
          needsMinutes: e.needsMinutes,
          roomId: e.roomId ?? "",
        }}
      />
    </DetailShell>
  );
}
