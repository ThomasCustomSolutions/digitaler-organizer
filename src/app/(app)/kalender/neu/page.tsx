import { addHours, startOfHour } from "date-fns";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { fmt } from "@/lib/format";
import { EventForm } from "../event-form";
import { createEvent } from "../actions";

export const metadata = { title: "Neuer Termin" };

export default async function NewEventPage({ searchParams }: PageProps<"/kalender/neu">) {
  await requirePermission("kalender.anlegen");
  const { datum } = await searchParams;
  const day = typeof datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(datum) ? datum : fmt(new Date(), "yyyy-MM-dd");

  // Vorschlag: nächste volle Stunde, eine Stunde lang
  const start = addHours(startOfHour(new Date()), 1);
  return (
    <div className="max-w-2xl">
      <PageHeader title="Neuer Termin" />
      <EventForm
        action={createEvent}
        cancelHref={`/kalender?tag=${day}`}
        values={{
          title: "",
          description: "",
          location: "",
          allDay: false,
          startDate: day,
          startTime: fmt(start, "HH:mm"),
          endDate: day,
          endTime: fmt(addHours(start, 1), "HH:mm"),
          reminder: "15",
          isPublic: false,
          recurrence: "",
          recurrenceUntil: "",
        }}
      />
    </div>
  );
}
