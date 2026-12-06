import { getT } from "@/server/i18n";
import Link from "next/link";
import { DoorOpen, Eye, EyeOff, FileText, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/session";
import { canSeeEvent } from "@/server/access";
import { buttonClass, PageHeader } from "@/components/ui";
import { calendarRange, MonthCalendar, type CalendarEvent } from "@/components/month-calendar";
import { expandEvents, overlapsRange } from "@/lib/recurrence";
import { birthdayEvents, birthdaysBetween } from "@/server/birthdays";
import { eventRole } from "@/components/event-role";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Kalender") };
}

export default async function CalendarPage({ searchParams }: PageProps<"/kalender">) {
  const tr = await getT();
  const user = await requireUser();
  const sp = await searchParams;
  const range = calendarRange(sp);
  const showHidden = sp.ausgeblendet === "1";
  const me = await db.user.findUnique({ where: { id: user.id }, select: { hiddenEvents: true } });
  const hiddenIds = new Set(me?.hiddenEvents ?? []);

  const events: CalendarEvent[] = [
    // Geburtstage zuerst, damit sie in vollen Tagen sichtbar bleiben
    ...birthdayEvents(await birthdaysBetween(user, range.gridStart, range.gridEnd)),
    ...expandEvents(
      await db.event.findMany({
        where: { AND: [canSeeEvent(user), overlapsRange(range.gridStart, range.gridEnd)] },
        include: {
          owner: { select: { name: true } },
          room: { select: { name: true } },
          shares: { where: { userId: user.id }, select: { userId: true } },
        },
      }),
      range.gridStart,
      range.gridEnd,
    )
      .map((e) => ({ ...e, hidden: hiddenIds.has(e.id), role: eventRole(e, user.id) }))
      .filter((e) => showHidden || !e.hidden),
  ];
  const hiddenCount = hiddenIds.size;
  const toolLink = "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-text";
  const toolbar = (
    <div className="ml-auto flex flex-wrap items-center gap-1">
      <Link href="/kalender/protokolle" className={toolLink}>
        <FileText className="size-3.5" /> {tr("Protokolle")}</Link>
      <Link href="/kalender/raeume" className={toolLink}>
        <DoorOpen className="size-3.5" /> {tr("Räume")}</Link>
      {hiddenCount > 0 && (
        <Link
          href={(() => {
            const q = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string"));
            if (showHidden) q.delete("ausgeblendet");
            else q.set("ausgeblendet", "1");
            return `/kalender${q.size ? `?${q}` : ""}`;
          })()}
          className={toolLink}
        >
          {showHidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          {showHidden ? tr("Ausgeblendete verbergen") : tr("{n} ausgeblendet", { n: hiddenCount })}
        </Link>
      )}
    </div>
  );

  const canCreate = can(user, "kalender.anlegen");

  return (
    <>
      <PageHeader
        title={tr("Kalender")}
        description={can(user, "kalender.sehen") ? tr("Termine, Räume und Protokolle") : tr("Öffentliche Termine")}
        primary={
          canCreate && (
            <Link href={`/kalender/neu?datum=${tr.fmt(range.selected, "yyyy-MM-dd")}`} className={buttonClass()}>
              <Plus className="size-4" /> {tr("Neuer Termin")}</Link>
          )
        }
      />
      <MonthCalendar
        events={events}
        range={range}
        basePath="/kalender"
        canCreate={canCreate}
        currentUserId={user.id}
        extraParams={showHidden ? { ausgeblendet: "1" } : {}}
        toolbar={toolbar}
      />
    </>
  );
}
