import { getT } from "@/server/i18n";
import Link from "next/link";
import { History, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteLogEntries } from "./actions";
import { SelectToggle } from "./select-toggle";
import { DeleteMode } from "./delete-mode";
import { subDays } from "date-fns";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { ACTIONS, AREAS, RETENTION_DAYS, type Action, type Area } from "@/server/activity";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, buttonClass, cn } from "@/components/ui";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Protokoll") };
}

const PAGE = 50;

const isArea = (v: unknown): v is Area => typeof v === "string" && v in AREAS;
const isAction = (v: unknown): v is Action => typeof v === "string" && v in ACTIONS;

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
  action === "geloescht" || action === "anmeldung_fehlgeschlagen" || action === "gesperrt" || action === "verweigert"
    ? "danger"
    : action === "angelegt" || action === "hochgeladen" || action === "neue_version"
      ? "success"
      : "neutral";

export default async function ActivityPage({ searchParams }: PageProps<"/admin/protokoll">) {
  const tr = await getT();
  await requireAdmin();
  const sp = await searchParams;
  const area = isArea(sp.bereich) ? sp.bereich : null;
  const action = isAction(sp.aktion) ? sp.aktion : null;
  const userId = typeof sp.nutzer === "string" && sp.nutzer ? sp.nutzer : null;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const page = Math.max(1, Number(sp.seite) || 1);
  const deleted = typeof sp.geloescht === "string" ? Number(sp.geloescht) || 0 : null;

  // Alte Einträge aufräumen
  await db.activityLog.deleteMany({ where: { createdAt: { lt: subDays(new Date(), RETENTION_DAYS) } } });

  const where = {
    ...(area && { area }),
    ...(action && { action }),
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
    if (action) s.set("aktion", action);
    if (userId) s.set("nutzer", userId);
    if (q) s.set("q", q);
    if (p > 1) s.set("seite", String(p));
    const str = s.toString();
    return `/admin/protokoll${str ? `?${str}` : ""}`;
  };

  // Aktionen in der Auswahl alphabetisch nach angezeigtem Namen (erster Buchstabe groß)
  const actionOptions = Object.entries(ACTIONS)
    .map(([k, v]) => {
      const label = tr(v);
      return [k, label.charAt(0).toUpperCase() + label.slice(1)] as const;
    })
    .sort((a, b) => a[1].localeCompare(b[1], tr.intl));

  // Nach Tagen gruppieren
  const groups: { day: string; items: typeof entries }[] = [];
  for (const e of entries) {
    const day = tr.fmt(e.createdAt, "yyyy-MM-dd");
    if (groups.at(-1)?.day !== day) groups.push({ day, items: [] });
    groups.at(-1)!.items.push(e);
  }

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={tr("Aktivitätsprotokoll")}
        description={tr("Wer hat wann was geändert · {RETENTION_DAYS} Tage aufbewahrt", { RETENTION_DAYS })}
      />
      <form key={`${userId}|${area}|${action}|${q}`} className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.4fr_auto]">
        <Select name="nutzer" defaultValue={userId ?? ""} aria-label={tr("Nutzer")}>
          <option value="">{tr("Alle Nutzer")}</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
        <Select name="bereich" defaultValue={area ?? ""} aria-label={tr("Bereich")}>
          <option value="">{tr("Alle Bereiche")}</option>
          {Object.entries(AREAS).map(([k, v]) => (
            <option key={k} value={k}>
              {tr(v)}
            </option>
          ))}
        </Select>
        <Select name="aktion" defaultValue={action ?? ""} aria-label={tr("Aktion")}>
          <option value="">{tr("Alle Aktionen")}</option>
          {actionOptions.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
        <Input name="q" type="search" defaultValue={q} placeholder={tr("Titel oder Name …")} aria-label={tr("Suchen")} />
        <Button variant="secondary">{tr("Filtern")}</Button>
      </form>

      {deleted !== null && (
        <p className="mb-4 rounded-lg bg-success-soft px-3 py-2 text-sm text-success" role="status">
          {tr("{n} Protokolleinträge gelöscht.", { n: deleted })}
        </p>
      )}
      {entries.length === 0 ? (
        <Card>
          <EmptyState
            icon={<History className="size-8" />}
            title={tr("Keine Einträge")}
            text={tr("Für diese Auswahl gibt es nichts.")}
          />
        </Card>
      ) : (
        <DeleteMode
          initial={deleted !== null}
          tools={
            <>
              <form id="log-auswahl" action={deleteLogEntries}>
                <input type="hidden" name="zurueck" value={link(page)} />
                <ConfirmButton confirm={tr("Markierte Protokolleinträge endgültig löschen?")} variant="danger" size="sm">
                  <Trash2 className="size-4" /> {tr("Markierte löschen")}
                </ConfirmButton>
              </form>
              {(area || action || userId || q) && (
                <form action={deleteLogEntries}>
                  <input type="hidden" name="alle" value="1" />
                  <input type="hidden" name="bereich" value={area ?? ""} />
                  <input type="hidden" name="aktion" value={action ?? ""} />
                  <input type="hidden" name="nutzer" value={userId ?? ""} />
                  <input type="hidden" name="q" value={q} />
                  <input type="hidden" name="zurueck" value={link(1)} />
                  <ConfirmButton
                    confirm={tr("Alle {n} Treffer dieser Auswahl endgültig löschen?", { n: total })}
                    variant="danger"
                    size="sm"
                  >
                    <Trash2 className="size-4" /> {tr("Alle {n} Treffer löschen", { n: total })}
                  </ConfirmButton>
                </form>
              )}
              <SelectToggle />
            </>
          }
        >
          <div className="flex flex-col gap-5">
            {groups.map((g) => (
              <Card key={g.day}>
                <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold">
                  {tr.relativeDay(g.items[0].createdAt)}
                  {tr.relativeDay(g.items[0].createdAt).includes(",")
                    ? ""
                    : `, ${tr.fmt(g.items[0].createdAt, "d. MMMM yyyy")}`}
                </h2>
                <ul className="divide-y divide-border">
                  {g.items.map((e) => {
                    const href = targetHref(e.area, e.action, e.title, e.targetId);
                    return (
                      <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                        <input
                          type="checkbox"
                          name="id"
                          value={e.id}
                          form="log-auswahl"
                          aria-label={tr("Eintrag markieren")}
                          className="nur-loeschmodus size-4 shrink-0 self-center"
                        />
                        <span className="w-11 shrink-0 text-muted tabular-nums">{tr.fmt(e.createdAt, "HH:mm")}</span>
                        <span className="font-medium">
                          {e.userId ? (
                            <Link
                              href={`/admin/protokoll?nutzer=${e.userId}${area ? `&bereich=${area}` : ""}${action ? `&aktion=${action}` : ""}`}
                              className="hover:underline"
                            >
                              {e.actorName}
                            </Link>
                          ) : (
                            e.actorName
                          )}
                        </span>
                        {isAction(e.action) ? (
                          <Link
                            href={`/admin/protokoll?aktion=${e.action}${area ? `&bereich=${area}` : ""}${userId ? `&nutzer=${userId}` : ""}`}
                            title={tr("Nur diese Aktion zeigen")}
                            className="rounded-full focus-visible:outline-2"
                          >
                            <Badge tone={tone(e.action)}>{tr(ACTIONS[e.action])}</Badge>
                          </Link>
                        ) : (
                          <Badge tone={tone(e.action)}>{e.action}</Badge>
                        )}
                        <span className="min-w-0 flex-1 basis-48 break-words">
                          {href ? (
                            <Link prefetch={false} href={href} className="hover:text-accent hover:underline">
                              {e.title}
                            </Link>
                          ) : (
                            e.title
                          )}
                        </span>
                        <span className="text-xs text-muted">{tr(AREAS[e.area as Area] ?? e.area)}</span>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ))}
          </div>
        </DeleteMode>
      )}

      {pages > 1 && (
        <nav className="mt-5 flex items-center justify-between text-sm" aria-label={tr("Seiten")}>
          <Link
            href={link(page - 1)}
            aria-disabled={page <= 1}
            className={cn(buttonClass("secondary", "sm"), page <= 1 && "pointer-events-none opacity-50")}
          >
            {tr("Neuere")}</Link>
          <span className="text-muted">
            {tr("Seite {page} von {pages}", { page, pages })}
          </span>
          <Link
            href={link(page + 1)}
            aria-disabled={page >= pages}
            className={cn(buttonClass("secondary", "sm"), page >= pages && "pointer-events-none opacity-50")}
          >
            {tr("Ältere")}</Link>
        </nav>
      )}
    </div>
  );
}
