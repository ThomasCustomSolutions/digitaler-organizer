import { getT } from "@/server/i18n";
import Link from "next/link";
import { addDays, endOfDay, isToday, parse, startOfDay, subDays } from "date-fns";
import { ChevronLeft, ChevronRight, DoorOpen, Plus, Trash2, Users } from "lucide-react";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/session";
import { roomBookings } from "@/server/rooms";
import { Card, EmptyState, PageHeader, buttonClass, cn } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { RoomForm } from "./room-form";
import { deleteRoom } from "./actions";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Räume") };
}

/** Sichtbarer Tagesbereich der Belegungsleiste */
const FROM_H = 7;
const TO_H = 20;

/** Raumbelegung eines Tages mit freien Zeiten. Admins legen hier Räume an. */
export default async function RoomsPage({ searchParams }: PageProps<"/kalender/raeume">) {
  const tr = await getT();
  const user = await requireUser();
  const sp = await searchParams;
  const parsed = typeof sp.tag === "string" ? parse(sp.tag, "yyyy-MM-dd", new Date()) : null;
  const day = parsed && !isNaN(parsed.getTime()) ? startOfDay(parsed) : startOfDay(new Date());
  const [rooms, bookings] = await Promise.all([
    db.room.findMany({ orderBy: { name: "asc" } }),
    roomBookings(user, day, endOfDay(day)),
  ]);
  const isAdmin = user.role === "admin";
  const canCreate = can(user, "kalender.anlegen");
  const span = (TO_H - FROM_H) * 60;
  const pos = (d: Date) => {
    const m = d < day ? 0 : d > endOfDay(day) ? 24 * 60 : d.getHours() * 60 + d.getMinutes();
    return Math.min(100, Math.max(0, ((m - FROM_H * 60) / span) * 100));
  };
  const dayParam = (d: Date) => `?tag=${tr.fmt(d, "yyyy-MM-dd")}`;
  const nowFree = (list: { start: Date; end: Date }[]) => {
    const now = new Date();
    return !list.some((b) => b.start <= now && b.end > now);
  };

  return (
    <>
      <PageHeader
        title={tr("Räume")}
        description={tr("Belegung pro Tag. Beim Termin schlägt der Kalender freie Räume vor.")}
        action={
          <Link href="/kalender" className={buttonClass("secondary", "sm")}>
            {tr("Zum Kalender")}</Link>
        }
      />
      {isAdmin && (
        <div className="mb-6">
          <RoomForm />
        </div>
      )}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="font-semibold">
            {tr("Belegung")}{" "}{tr.relativeDay(day)}
            {tr.relativeDay(day).includes(",") ? "" : `, ${tr.fmt(day, "d. MMMM")}`}
          </h2>
          <div className="flex items-center gap-1">
            <Link href={dayParam(subDays(day, 1))} className={buttonClass("ghost", "sm")} aria-label={tr("Vorheriger Tag")}>
              <ChevronLeft className="size-4" />
            </Link>
            <Link href="/kalender/raeume" className={buttonClass("secondary", "sm")}>
              {tr("Heute")}</Link>
            <Link href={dayParam(addDays(day, 1))} className={buttonClass("ghost", "sm")} aria-label={tr("Nächster Tag")}>
              <ChevronRight className="size-4" />
            </Link>
          </div>
        </div>
        {rooms.length === 0 ? (
          <EmptyState
            icon={<DoorOpen className="size-7" />}
            title={tr("Noch keine Räume")}
            text={isAdmin ? tr("Lege oben den ersten Raum an.") : tr("Räume legt ein Admin an.")}
          />
        ) : (
          <ul className="divide-y divide-border">
            <li className="hidden px-4 pt-2 text-[11px] text-muted sm:flex">
              <span className="w-48 shrink-0" />
              <span className="relative h-4 flex-1">
                {Array.from({ length: TO_H - FROM_H + 1 }, (_, i) => FROM_H + i)
                  .filter((h) => h % 2 === 1)
                  .map((h) => (
                    <span key={h} className="absolute -translate-x-1/2" style={{ left: `${((h - FROM_H) / (TO_H - FROM_H)) * 100}%` }}>
                      {h}
                    </span>
                  ))}
              </span>
              <span className="w-24 shrink-0" />
            </li>
            {rooms.map((r) => {
              const list = (bookings.get(r.id) ?? []).sort((a, b) => a.start.getTime() - b.start.getTime());
              return (
                <li key={r.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                  <div className="w-48 shrink-0">
                    <p className="flex items-center gap-1.5 font-medium">
                      <DoorOpen className="size-4 text-muted" /> {r.name}
                    </p>
                    <p className="text-xs text-muted">
                      {r.capacity && (
                        <span className="mr-2 inline-flex items-center gap-1">
                          <Users className="size-3" /> {r.capacity}
                        </span>
                      )}
                      {r.description}
                    </p>
                  </div>
                  <div className="flex-1">
                    <div className="relative h-7 overflow-hidden rounded-md bg-success-soft" title={tr("Grün = frei")}>
                      {list.map((b) => (
                        <Link prefetch={false}
                          key={`${b.eventId}-${b.start.getTime()}`}
                          href={`/kalender/${b.eventId}`}
                          className={cn(
                            "absolute inset-y-0 truncate border-x border-surface px-1 text-[11px] leading-7",
                            b.mine ? "bg-accent text-accent-text" : "bg-danger text-white",
                          )}
                          style={{ left: `${pos(b.start)}%`, width: `${Math.max(1, pos(b.end) - pos(b.start))}%` }}
                          title={`${tr.fmt(b.start, "HH:mm")}–${tr.fmt(b.end, "HH:mm")} ${b.title}`}
                        >
                          {b.title}
                        </Link>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {list.length === 0
                        ? tr("Den ganzen Tag frei")
                        : list.map((b) => `${tr.fmt(b.start, "HH:mm")}–${tr.fmt(b.end, "HH:mm")} ${b.title}`).join(" · ")}
                      {isToday(day) && list.length > 0 && (nowFree(list) ? tr(" · gerade frei") : tr(" · gerade belegt"))}
                    </p>
                  </div>
                  <div className="flex w-24 shrink-0 items-center justify-end gap-1">
                    {canCreate && (
                      <Link
                        href={`/kalender/neu?datum=${tr.fmt(day, "yyyy-MM-dd")}&raum=${r.id}`}
                        className={buttonClass("ghost", "sm")}
                        aria-label={tr("Termin in {name} anlegen", { name: r.name })}
                        title={tr("Termin in diesem Raum anlegen")}
                      >
                        <Plus className="size-4" />
                      </Link>
                    )}
                    {isAdmin && (
                      <form action={deleteRoom.bind(null, r.id)}>
                        <ConfirmButton
                          confirm={tr("Raum „{name}“ löschen? Termine bleiben erhalten, nur ohne Raum.", { name: r.name })}
                          variant="ghost"
                          size="sm"
                          aria-label={tr("{name} löschen", { name: r.name })}
                        >
                          <Trash2 className="size-4" />
                        </ConfirmButton>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
