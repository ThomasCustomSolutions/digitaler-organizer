import Link from "next/link";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/session";
import { canSeeEvent } from "@/server/access";
import { buttonClass, PageHeader } from "@/components/ui";
import { calendarRange, MonthCalendar } from "@/components/month-calendar";
import { fmt } from "@/lib/format";

export const metadata = { title: "Kalender" };

export default async function CalendarPage({ searchParams }: PageProps<"/kalender">) {
  const user = await requireUser();
  const range = calendarRange(await searchParams);

  const events = await db.event.findMany({
    where: { AND: [canSeeEvent(user), { start: { lte: range.gridEnd } }, { end: { gte: range.gridStart } }] },
    include: { owner: { select: { name: true } } },
    orderBy: [{ allDay: "desc" }, { start: "asc" }],
  });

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
