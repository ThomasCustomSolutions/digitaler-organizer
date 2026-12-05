import { addHours, startOfHour } from "date-fns";
import { requirePermission } from "@/lib/session";
import { linkOptions } from "@/server/event-links";
import { PageHeader } from "@/components/ui";
import { fmt } from "@/lib/format";
import { EventForm } from "../event-form";
import { createEvent } from "../actions";

export const metadata = { title: "Neuer Termin" };

export default async function NewEventPage({ searchParams }: PageProps<"/kalender/neu">) {
  const user = await requirePermission("kalender.anlegen");
  const { datum, kontakt, dokument } = await searchParams;
  const options = await linkOptions(user);
  // Vorauswahl, z. B. „Termin mit diesem Kontakt“ von der Kontaktseite
  const pre = (list: typeof options.contacts, id: unknown) => list?.filter((o) => o.id === id) ?? [];
  const day = typeof datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(datum) ? datum : fmt(new Date(), "yyyy-MM-dd");

  // Vorschlag: nächste volle Stunde, eine Stunde lang
  // Am gewählten Tag zur nächsten vollen Stunde (ab 23 Uhr endet er am Folgetag)
  const next = addHours(startOfHour(new Date()), 1);
  const start = new Date(`${day}T${fmt(next, "HH")}:00`);
  const end = addHours(start, 1);
  return (
    <div className="max-w-2xl">
      <PageHeader title="Neuer Termin" />
      <EventForm
        action={createEvent}
        cancelHref={`/kalender?tag=${day}`}
        links={{
          contacts: options.contacts && { options: options.contacts, selected: pre(options.contacts, kontakt) },
          documents: options.documents && { options: options.documents, selected: pre(options.documents, dokument) },
        }}
        values={{
          title: "",
          description: "",
          location: "",
          allDay: false,
          startDate: day,
          startTime: fmt(start, "HH:mm"),
          endDate: fmt(end, "yyyy-MM-dd"),
          endTime: fmt(end, "HH:mm"),
          reminder: "15",
          isPublic: false,
          recurrence: "",
          recurrenceUntil: "",
        }}
      />
    </div>
  );
}
