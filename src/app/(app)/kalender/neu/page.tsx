import { getT } from "@/server/i18n";
import { addHours, startOfHour } from "date-fns";
import { can, requirePermission } from "@/lib/session";
import { db } from "@/lib/db";
import { linkOptions } from "@/server/event-links";
import { PageHeader } from "@/components/ui";
import { EventForm } from "../event-form";
import { createEvent } from "../actions";
import { DetailShell } from "@/components/detail-shell";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Neuer Termin") };
}

export default async function NewEventPage({ searchParams }: PageProps<"/kalender/neu">) {
  const tr = await getT();
  const user = await requirePermission("kalender.anlegen");
  const { datum, kontakt, dokument, raum, zeit } = await searchParams;
  const [options, rooms] = await Promise.all([
    linkOptions(user),
    db.room.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, capacity: true } }),
  ]);
  // Vorauswahl, z. B. „Termin mit diesem Kontakt“ von der Kontaktseite
  const pre = (list: typeof options.contacts, id: unknown) => list?.filter((o) => o.id === id) ?? [];
  const day = typeof datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(datum) ? datum : tr.fmt(new Date(), "yyyy-MM-dd");

  // Vorschlag: nächste volle Stunde, eine Stunde lang
  // Am gewählten Tag zur nächsten vollen Stunde (ab 23 Uhr endet er am Folgetag)
  const next = addHours(startOfHour(new Date()), 1);
  // ?zeit=HH:mm, z. B. aus der Raumbelegung
  const hour = typeof zeit === "string" && /^\d{2}:\d{2}$/.test(zeit) ? zeit : `${tr.fmt(next, "HH")}:00`;
  const start = new Date(`${day}T${hour}`);
  // Abbrechen und Speichern führen dorthin zurück, wo man herkam (Dokument, Kontakt, Raumbelegung)
  const id = (v: unknown) => (typeof v === "string" && /^[\w-]{1,64}$/.test(v) ? v : null);
  const origin = id(dokument)
    ? `/dokumente/${id(dokument)}`
    : id(kontakt)
      ? `/kontakte/${id(kontakt)}`
      : id(raum)
        ? `/kalender/raeume?tag=${day}`
        : null;
  const end = addHours(start, 1);
  return (
    <DetailShell backHref={origin ?? `/kalender?tag=${day}`} className="max-w-2xl">
      <PageHeader title={tr("Neuer Termin")} />
      <EventForm
        action={createEvent}
        cancelHref={origin ?? `/kalender?tag=${day}`}
        backTo={origin ?? undefined}
        links={{
          contacts: options.contacts && { options: options.contacts, selected: pre(options.contacts, kontakt) },
          documents: options.documents && { options: options.documents, selected: pre(options.documents, dokument) },
          canCreateContact: can(user, "kontakte.anlegen"),
          canUploadDocument: can(user, "dokumente.anlegen"),
        }}
        rooms={rooms}
        values={{
          title: "",
          description: "",
          location: "",
          allDay: false,
          startDate: day,
          startTime: tr.fmt(start, "HH:mm"),
          endDate: tr.fmt(end, "yyyy-MM-dd"),
          endTime: tr.fmt(end, "HH:mm"),
          reminder: "15",
          isPublic: false,
          recurrence: "",
          recurrenceUntil: "",
          category: "",
          meetingUrl: "",
          needsMinutes: false,
          roomId: typeof raum === "string" ? raum : "",
        }}
      />
    </DetailShell>
  );
}
