import Link from "next/link";
import { History } from "lucide-react";
import { subDays } from "date-fns";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { ACTIONS, AREAS, RETENTION_DAYS, type Action, type Area } from "@/server/activity";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, buttonClass, cn } from "@/components/ui";
import { fmt, relativeDay } from "@/lib/format";

export const metadata = { title: "Protokoll" };

const PAGE = 50;

const isArea = (v: unknown): v is Area => typeof v === "string" && v in AREAS;

function targetHref(area: string, action: string, title: string, id: string | null) {
  if (!id || action === "geloescht") return null;
  switch (area) {
    case "kalender":
      return `/kalender/${id}`;
    case "kontakte":
      return `/kontakte/${id}`;
    case "dokumente":
      return `/dokumente/${id}`;
    case "aufgaben":
      return title.startsWith("Liste „") ? `/aufgaben?liste=${id}` : `/aufgaben/${id}`;
    case "nutzer":
      return `/admin/nutzer/${id}`;
    default:
      return null;
  }
}

const tone = (action: string): "danger" | "success" | "neutral" =>
  action === "geloescht" || action === "anmeldung_fehlgeschlagen" || action === "gesperrt"
    ? "danger"
    : action === "angelegt" || action === "hochgeladen"
      ? "success"
      : "neutral";

export default async function ActivityPage({ searchParams }: PageProps<"/admin/protokoll">) {
  await requireAdmin();
  const sp = await searchParams;
  const area = isArea(sp.bereich) ? sp.bereich : null;
  const userId = typeof sp.nutzer === "string" && sp.nutzer ? sp.nutzer : null;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const page = Math.max(1, Number(sp.seite) || 1);

  // Alte Einträge aufräumen
  await db.activityLog.deleteMany({ where: { createdAt: { lt: subDays(new Date(), RETENTION_DAYS) } } });

  const where = {
    ...(area && { area }),
    ...(userId && { userId }),
    ...(q && {
      OR: [
        { title: { contains: q, mode: "insensitive" as const } },
        { actorName: { contains: q, mode: "insensitive" as const } },
      ],
    }),
  };
  const [entries, total, users] = await Promise.all([
    db.activityLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE }),
    db.activityLog.count({ where }),
    db.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const link = (p: number) => {
    const s = new URLSearchParams();
    if (area) s.set("bereich", area);
    if (userId) s.set("nutzer", userId);
    if (q) s.set("q", q);
    if (p > 1) s.set("seite", String(p));
    const str = s.toString();
    return `/admin/protokoll${str ? `?${str}` : ""}`;
  };

  // Nach Tagen gruppieren
  const groups: { day: string; items: typeof entries }[] = [];
  for (const e of entries) {
    const day = fmt(e.createdAt, "yyyy-MM-dd");
    if (groups.at(-1)?.day !== day) groups.push({ day, items: [] });
    groups.at(-1)!.items.push(e);
  }

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Aktivitätsprotokoll"
        description={`Wer hat wann was geändert. Einträge werden ${RETENTION_DAYS} Tage aufbewahrt.`}
      />
      <form className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1.4fr_auto]">
        <Select name="nutzer" defaultValue={userId ?? ""} aria-label="Nutzer">
          <option value="">Alle Nutzer</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
        <Select name="bereich" defaultValue={area ?? ""} aria-label="Bereich">
          <option value="">Alle Bereiche</option>
          {Object.entries(AREAS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Input name="q" type="search" defaultValue={q} placeholder="Titel oder Name …" aria-label="Suchen" />
        <Button variant="secondary">Filtern</Button>
      </form>

      {entries.length === 0 ? (
        <Card>
          <EmptyState
            icon={<History className="size-8" />}
            title="Keine Einträge"
            text="Für diese Auswahl gibt es nichts."
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g) => (
            <Card key={g.day}>
              <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold">
                {relativeDay(g.items[0].createdAt)}
                {relativeDay(g.items[0].createdAt).includes(",")
                  ? ""
                  : `, ${fmt(g.items[0].createdAt, "d. MMMM yyyy")}`}
              </h2>
              <ul className="divide-y divide-border">
                {g.items.map((e) => {
                  const href = targetHref(e.area, e.action, e.title, e.targetId);
                  return (
                    <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                      <span className="w-11 shrink-0 text-muted tabular-nums">{fmt(e.createdAt, "HH:mm")}</span>
                      <span className="font-medium">
                        {e.userId ? (
                          <Link
                            href={`/admin/protokoll?nutzer=${e.userId}${area ? `&bereich=${area}` : ""}`}
                            className="hover:underline"
                          >
                            {e.actorName}
                          </Link>
                        ) : (
                          e.actorName
                        )}
                      </span>
                      <Badge tone={tone(e.action)}>{ACTIONS[e.action as Action] ?? e.action}</Badge>
                      <span className="min-w-0 flex-1 basis-48 break-words">
                        {href ? (
                          <Link href={href} className="hover:text-accent hover:underline">
                            {e.title}
                          </Link>
                        ) : (
                          e.title
                        )}
                      </span>
                      <span className="text-xs text-muted">{AREAS[e.area as Area] ?? e.area}</span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="mt-5 flex items-center justify-between text-sm" aria-label="Seiten">
          <Link
            href={link(page - 1)}
            aria-disabled={page <= 1}
            className={cn(buttonClass("secondary", "sm"), page <= 1 && "pointer-events-none opacity-50")}
          >
            Neuere
          </Link>
          <span className="text-muted">
            Seite {page} von {pages}
          </span>
          <Link
            href={link(page + 1)}
            aria-disabled={page >= pages}
            className={cn(buttonClass("secondary", "sm"), page >= pages && "pointer-events-none opacity-50")}
          >
            Ältere
          </Link>
        </nav>
      )}
    </div>
  );
}
