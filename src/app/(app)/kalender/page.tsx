import Link from "next/link";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/session";
import { canSeeEvent } from "@/server/access";
import { buttonClass, PageHeader } from "@/components/ui";
import { calendarRange, MonthCalendar, type CalendarEvent } from "@/components/month-calendar";
import { fmt } from "@/lib/format";
import { expandEvents, overlapsRange } from "@/lib/recurrence";
import { birthdayEvents, birthdaysBetween } from "@/server/birthdays";

export const metadata = { title: "Kalender" };

export default async function CalendarPage({ searchParams }: PageProps<"/kalender">) {
  const user = await requireUser();
  const range = calendarRange(await searchParams);

  const events: CalendarEvent[] = [
    // Geburtstage zuerst, damit sie in vollen Tagen sichtbar bleiben
    ...birthdayEvents(await birthdaysBetween(user, range.gridStart, range.gridEnd)),
    ...expandEvents(
      await db.event.findMany({
        where: { AND: [canSeeEvent(user), overlapsRange(range.gridStart, range.gridEnd)] },
        include: { owner: { select: { name: true } } },
      }),
      range.gridStart,
      range.gridEnd,
    ),
  ];

  const canCreate = can(user, "kalender.anlegen");

  return (
    <>
      <PageHeader
        title="Kalender"
        description={can(user, "kalender.sehen") ? undefined : "Du siehst alle öffentlichen Termine."}
        action={
          canCreate && (
            <Link href={`/kalender/neu?datum=${fmt(range.selected, "yyyy-MM-dd")}`} className={buttonClass()}>
              <Plus className="size-4" /> Neuer Termin
            </Link>
          )
        }
      />
      <MonthCalendar events={events} range={range} basePath="/kalender" canCreate={canCreate} currentUserId={user.id} />
    </>
  );
}
