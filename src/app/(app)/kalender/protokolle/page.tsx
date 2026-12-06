import { getT } from "@/server/i18n";
import Link from "next/link";
import { subDays } from "date-fns";
import { Check, FilePlus2, FileText, RotateCcw } from "lucide-react";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/session";
import { canEdit, canSeeEvent } from "@/server/access";
import { notHidden } from "@/server/hidden-events";
import { expandEvents, overlapsRange } from "@/lib/recurrence";
import { Badge, Button, Card, EmptyState, PageHeader, buttonClass, cn } from "@/components/ui";
import { createMinutesDocument, setMinutesDone } from "../actions";
import { DetailShell } from "@/components/detail-shell";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Meeting-Protokolle") };
}

const RANGES = [30, 90, 365] as const;

/** Vergangene Meetings mit Häkchen „Protokoll nötig“ und ihr Protokoll-Status (je Vorkommen). */
export default async function MinutesPage({ searchParams }: PageProps<"/kalender/protokolle">) {
  const tr = await getT();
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
  const canCreateDoc = can(user, "dokumente.anlegen");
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
    <DetailShell backHref="/kalender" backLabel={tr("Kalender")}>
      <PageHeader
        title={tr("Meeting-Protokolle")}
        description={tr("Vergangene Meetings mit „Protokoll nötig“. {open} {v1}.", { open, v1: open === 1 ? tr("Protokoll fehlt") : tr("Protokolle fehlen") })}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <nav className="flex gap-1 rounded-lg bg-surface-2 p-0.5" aria-label={tr("Status")}>
          <Link href={q({ status: "offen" })} className={tab(onlyOpen)}>
            {tr("Offen (")}{open})
          </Link>
          <Link href={q({ status: "alle" })} className={tab(!onlyOpen)}>
            {tr("Alle (")}{rows.length})
          </Link>
        </nav>
        <nav className="flex gap-1 rounded-lg bg-surface-2 p-0.5" aria-label={tr("Zeitraum")}>
          {RANGES.map((r) => (
            <Link key={r} href={q({ tage: String(r) })} className={tab(r === days)}>
              {r === 365 ? tr("1 Jahr") : tr("{r} Tage", { r })}
            </Link>
          ))}
        </nav>
      </div>
      <Card>
        {shown.length === 0 ? (
          <EmptyState
            icon={<FileText className="size-7" />}
            title={onlyOpen ? tr("Alle Protokolle erledigt") : tr("Keine Meetings mit Protokoll")}
            text={tr("Beim Termin das Häkchen „Meeting: Protokoll nötig“ setzen, dann erscheint er hier, sobald er vorbei ist.")}
          />
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((r) => (
              <li key={r.key} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="w-28 shrink-0 text-sm text-muted">{tr.fmt(r.start, "EEE d.M.yy")}</div>
                <div className="min-w-0 flex-1">
                  <Link prefetch={false} href={`/kalender/${r.id}?am=${encodeURIComponent(r.start.toISOString())}&zurueck=${encodeURIComponent("/kalender/protokolle")}`} className="font-medium hover:underline">
                    {r.title}
                  </Link>
                  <p className="text-xs text-muted">
                    {r.allDay ? "ganztags" : `${tr.fmt(r.start, "HH:mm")}–${tr.fmt(r.end, "HH:mm")}`}
                    {r.room && ` · ${r.room.name}`}
                    {r.ownerId !== user.id && ` · ${r.owner.name}`}
                    {r.done && tr(" · erledigt von {doneBy} am {v1}", { doneBy: r.done.doneBy, v1: tr.fmt(r.done.doneAt, "d.M.") })}
                  </p>
                </div>
                {r.done ? <Badge tone="success">{tr("Protokoll da")}</Badge> : <Badge tone="warning">{tr("Protokoll fehlt")}</Badge>}
                {r.done?.documentId ? (
                  <Link href={`/dokumente/${r.done.documentId}?zurueck=${encodeURIComponent("/kalender/protokolle")}`} className={buttonClass("secondary", "sm")}>
                    <FileText className="size-4" /> {tr("Öffnen")}
                  </Link>
                ) : (
                  canCreateDoc && (
                    <form action={createMinutesDocument.bind(null, r.id, r.start.toISOString())}>
                      <Button type="submit" variant="secondary" size="sm">
                        <FilePlus2 className="size-4" /> {tr("Protokoll anlegen")}
                      </Button>
                    </form>
                  )
                )}
                {canToggle.has(r.id) && (
                  <form action={setMinutesDone.bind(null, r.id, r.start.toISOString(), !r.done)}>
                    <Button type="submit" variant={r.done ? "ghost" : "secondary"} size="sm">
                      {r.done ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
                      {r.done ? tr("Wieder offen") : tr("Erledigt")}
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </DetailShell>
  );
}
