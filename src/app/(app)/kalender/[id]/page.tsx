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
import { createMinutesDocument, deleteEvent, setEventHidden, updateEvent } from "../actions";
import { backFrom } from "@/lib/back";
import { occurrencesBetween } from "@/lib/recurrence";
import { searchTeam } from "@/server/team";
import { ContactButtons } from "@/components/contact-buttons";
import { RoleBadge, eventRole } from "@/components/event-role";
import { Card } from "@/components/ui";
import { Crown, FilePlus2, FileText, UserCheck } from "lucide-react";
import Link from "next/link";
import { subDays, addDays } from "date-fns";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Termin") };
}

export default async function EventPage({ params, searchParams }: PageProps<"/kalender/[id]">) {
  const tr = await getT();
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  // Von der Übersicht geöffnet: Schließen führt dorthin zurück
  const fromDashboard = sp.zurueck === "uebersicht";
  const e = await db.event.findFirst({
    where: { AND: [{ id }, canSeeEvent(user)] },
    include: { shares: true, owner: { select: { name: true } }, minutes: true },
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

  // Vorkommen (bei Serien): ?am=ISO aus Kalender/Protokoll-Liste, sonst das letzte bis morgen bzw. das erste
  const now = new Date();
  const amParam = typeof sp.am === "string" ? new Date(sp.am) : null;
  const occ = (() => {
    if (!e.recurrence) return { start: e.start, end: e.end };
    if (amParam && !isNaN(amParam.getTime())) {
      const hit = occurrencesBetween(e, new Date(amParam.getTime() - 60_000), new Date(amParam.getTime() + 60_000)).find((o) => o.start.getTime() === amParam.getTime());
      if (hit) return hit;
    }
    const recent = occurrencesBetween(e, subDays(now, 400), addDays(now, 1)).filter((o) => o.start <= addDays(now, 1));
    return recent.at(-1) ?? { start: e.start, end: e.end };
  })();
  const backHref = fromDashboard ? "/" : backFrom(sp.zurueck, `/kalender?tag=${tr.fmt(occ.start, "yyyy-MM-dd")}`);
  const role = eventRole(e, user.id);
  // Teilnehmer: Organisator und eingeladene Nutzer mit ihren sichtbaren Kontaktdaten
  const team = await searchTeam(user, []);
  const person = (uid: string) => team.find((m) => m.id === uid);
  const people = [
    { id: e.ownerId, name: e.owner.name, organizer: true },
    ...e.shares.map((s) => ({ id: s.userId, name: person(s.userId)?.name ?? "?", organizer: false })),
  ];
  const minutes = e.minutes.find((m) => m.occurrence.getTime() === occ.start.getTime());
  const minutesDoc = minutes?.documentId ? await db.document.findUnique({ where: { id: minutes.documentId }, select: { id: true, name: true } }) : null;
  const canMinutes = e.needsMinutes && can(user, "dokumente.anlegen") && (role !== null || can(user, "kalender.alle"));

  return (
    <DetailShell backHref={backHref} className="max-w-2xl">
      <PageHeader
        title={permission === "read" ? tr("Termin") : tr("Termin bearbeiten")}
        action={
          <div className="flex items-center gap-2">
            {role && <RoleBadge role={role} tr={tr} />}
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
      {(e.shares.length > 0 || e.needsMinutes) && (
        <div className="mb-5 grid gap-4 sm:grid-cols-2">
          {e.shares.length > 0 && (
            <Card className={e.needsMinutes ? "p-4" : "p-4 sm:col-span-2"}>
              <h2 className="mb-2 text-sm font-semibold">{tr("Beteiligte")}</h2>
              <ul className="flex flex-col gap-2">
                {people.map((p) => {
                  const m = person(p.id);
                  return (
                    <li key={p.id} className="flex items-center gap-2 text-sm">
                      {p.organizer ? <Crown className="size-4 shrink-0 text-accent" aria-label={tr("Organisator")} /> : <UserCheck className="size-4 shrink-0 text-success" aria-label={tr("Teilnehmer")} />}
                      <Link href={`/kontakte/team/${p.id}?zurueck=${encodeURIComponent(`/kalender/${e.id}`)}`} className="min-w-0 flex-1 truncate hover:underline">
                        {p.name}
                        {p.id === user.id && <span className="text-muted"> {tr("(du)")}</span>}
                        <span className="text-xs text-muted"> · {p.organizer ? tr("Organisator") : tr("Teilnehmer")}</span>
                      </Link>
                      {p.id !== user.id && m && <ContactButtons email={m.email} phone={m.phone} mobile={m.mobile} size="sm" />}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
          {e.needsMinutes && (
            <Card className={e.shares.length > 0 ? "p-4" : "p-4 sm:col-span-2"}>
              <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
                <FileText className="size-4 text-muted" /> {tr("Protokoll|Meeting")}
                {e.recurrence && <span className="font-normal text-muted">· {tr.fmt(occ.start, "EEE d.M.yyyy")}</span>}
              </h2>
              {minutesDoc ? (
                <Link href={`/dokumente/${minutesDoc.id}?zurueck=${encodeURIComponent(`/kalender/${e.id}`)}`} className={buttonClass("secondary", "sm") + " mt-2"}>
                  <FileText className="size-4" /> {tr("Protokoll öffnen")}
                </Link>
              ) : (
                <>
                  <p className="mb-2 text-xs text-muted">
                    {minutes ? tr("Als erledigt markiert, aber noch kein Dokument angelegt.") : tr("Für dieses Meeting ist ein Protokoll notwendig.")}
                  </p>
                  {canMinutes && (
                    <form action={createMinutesDocument.bind(null, e.id, occ.start.toISOString())}>
                      <button type="submit" className={buttonClass("primary", "sm")}>
                        <FilePlus2 className="size-4" /> {tr("Protokoll anlegen")}
                      </button>
                    </form>
                  )}
                </>
              )}
            </Card>
          )}
        </div>
      )}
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
