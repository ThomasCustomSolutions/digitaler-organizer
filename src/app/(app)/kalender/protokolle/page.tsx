import Link from "next/link";
import { subDays } from "date-fns";
import { Check, FileText, RotateCcw } from "lucide-react";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/session";
import { canEdit, canSeeEvent } from "@/server/access";
import { notHidden } from "@/server/hidden-events";
import { expandEvents, overlapsRange } from "@/lib/recurrence";
import { Badge, Button, Card, EmptyState, PageHeader, buttonClass, cn } from "@/components/ui";
import { fmt } from "@/lib/format";
import { setMinutesDone } from "../actions";

export const metadata = { title: "Meeting-Protokolle" };

const RANGES = [30, 90, 365] as const;

/** Vergangene Meetings mit Häkchen „Protokoll nötig“ und ihr Protokoll-Status (je Vorkommen). */
export default async function MinutesPage({ searchParams }: PageProps<"/kalender/protokolle">) {
  const user = await requireUser();
  const sp = await searchParams;
  const onlyOpen = sp.status !== "alle";
  const days = RANGES.find((r) => String(r) === sp.tage) ?? 90;
  const now = new Date();
  const from = subDays(now, days);

  const where = { AND: [canSeeEvent(user), await notHidden(user.id), { needsMinutes: true }, overlapsRange(from, now)] };
  const [events, editable] = await Promise.all([
    db.event.findMany({
      where,
      include: { owner: { select: { name: true } }, room: { select: { name: true } }, minutes: true },
    }),
    can(user, "kalender.anlegen")
      ? db.event.findMany({ where: { AND: [where, canEdit(user, "kalender")] }, select: { id: true } })
      : [],
  ]);
  const canToggle = new Set(editable.map((e) => e.id));
  const rows = expandEvents(events, from, now)
    .filter((o) => o.end <= now)
    .map((o) => {
      const m = o.minutes.find((x) => x.occurrence.getTime() === o.start.getTime());
      return { ...o, done: m ?? null };
    })
    .sort((a, b) => b.start.getTime() - a.start.getTime());
  const open = rows.filter((r) => !r.done).length;
  const shown = onlyOpen ? rows.filter((r) => !r.done) : rows;
  const q = (p: Record<string, string>) => `?${new URLSearchParams({ status: onlyOpen ? "offen" : "alle", tage: String(days), ...p })}`;
  const tab = (active: boolean) =>
    cn("rounded-md px-2.5 py-1 text-xs font-medium", active ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text");

  return (
    <>
      <PageHeader
        title="Meeting-Protokolle"
        description={`Vergangene Meetings mit „Protokoll nötig“. ${open} ${open === 1 ? "Protokoll fehlt" : "Protokolle fehlen"}.`}
        action={
          <Link href="/kalender" className={buttonClass("secondary", "sm")}>
            Zum Kalender
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <nav className="flex gap-1 rounded-lg bg-surface-2 p-0.5" aria-label="Status">
          <Link href={q({ status: "offen" })} className={tab(onlyOpen)}>
            Offen ({open})
          </Link>
          <Link href={q({ status: "alle" })} className={tab(!onlyOpen)}>
            Alle ({rows.length})
          </Link>
        </nav>
        <nav className="flex gap-1 rounded-lg bg-surface-2 p-0.5" aria-label="Zeitraum">
          {RANGES.map((r) => (
            <Link key={r} href={q({ tage: String(r) })} className={tab(r === days)}>
              {r === 365 ? "1 Jahr" : `${r} Tage`}
            </Link>
          ))}
        </nav>
      </div>
      <Card>
        {shown.length === 0 ? (
          <EmptyState
            icon={<FileText className="size-7" />}
            title={onlyOpen ? "Alle Protokolle erledigt" : "Keine Meetings mit Protokoll"}
            text="Beim Termin das Häkchen „Meeting: Protokoll nötig“ setzen, dann erscheint er hier, sobald er vorbei ist."
          />
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((r) => (
              <li key={r.key} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="w-28 shrink-0 text-sm text-muted">{fmt(r.start, "EEE d.M.yy")}</div>
                <div className="min-w-0 flex-1">
                  <Link href={`/kalender/${r.id}`} className="font-medium hover:underline">
                    {r.title}
                  </Link>
                  <p className="text-xs text-muted">
                    {r.allDay ? "ganztags" : `${fmt(r.start, "HH:mm")}–${fmt(r.end, "HH:mm")}`}
                    {r.room && ` · ${r.room.name}`}
                    {r.ownerId !== user.id && ` · ${r.owner.name}`}
                    {r.done && ` · erledigt von ${r.done.doneBy} am ${fmt(r.done.doneAt, "d.M.")}`}
                  </p>
                </div>
                {r.done ? <Badge tone="success">Protokoll da</Badge> : <Badge tone="warning">Protokoll fehlt</Badge>}
                {canToggle.has(r.id) && (
                  <form action={setMinutesDone.bind(null, r.id, r.start.toISOString(), !r.done)}>
                    <Button type="submit" variant={r.done ? "ghost" : "secondary"} size="sm">
                      {r.done ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
                      {r.done ? "Wieder offen" : "Erledigt"}
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
