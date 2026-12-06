import { getT } from "@/server/i18n";
import Link from "next/link";
import { connection } from "next/server";
import { CalendarCheck, Globe, LogIn } from "lucide-react";
import { db } from "@/lib/db";
import { buttonClass } from "@/components/ui";
import { HelpButton } from "@/components/help-button";
import { calendarRange, MonthCalendar } from "@/components/month-calendar";
import { expandEvents, overlapsRange } from "@/lib/recurrence";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Öffentliche Termine") };
}

/** Öffentlicher Zugang: alle als öffentlich markierten Termine, ohne Anmeldung, nur lesen. */
export default async function PublicCalendarPage({ searchParams }: PageProps<"/oeffentlich">) {
  const tr = await getT();
  await connection();
  const range = calendarRange(await searchParams);
  const raw = await db.event.findMany({
    where: { AND: [{ isPublic: true }, overlapsRange(range.gridStart, range.gridEnd)] },
    select: {
      id: true,
      title: true,
      description: true,
      location: true,
      start: true,
      end: true,
      allDay: true,
      isPublic: true,
      recurrence: true,
      recurrenceUntil: true,
      ownerId: true,
      owner: { select: { name: true } },
    },
  });
  const events = expandEvents(raw, range.gridStart, range.gridEnd);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-bg px-4 pt-[env(safe-area-inset-top)] md:bg-bg/90 md:backdrop-blur md:px-8">
        <span className="flex items-center gap-2 font-semibold">
          <span className="grid size-7 place-items-center rounded-lg bg-accent text-accent-text">
            <CalendarCheck className="size-4" />
          </span>
          {"Organizer"}</span>
        <div className="flex items-center gap-2">
          <HelpButton />
          <Link href="/login" className={buttonClass("secondary", "sm")}>
            <LogIn className="size-4" /> {tr("Anmelden")}</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-10 md:px-8">
        <div className="mb-6">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Globe className="size-6 text-accent" /> {tr("Öffentliche Termine")}</h1>
          <p className="mt-1 text-sm text-muted">{tr("Für alle sichtbar, ohne Anmeldung.")}</p>
        </div>
        <MonthCalendar
          events={events.map((e) => ({ ...e, reminderMinutes: null }))}
          range={range}
          basePath="/oeffentlich"
          linkEvents={false}
        />
      </main>
    </div>
  );
}
