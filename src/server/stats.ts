import { getT } from "@/server/i18n";
import type { Tr } from "@/lib/i18n";
import "server-only";
import { addDays, addWeeks, endOfDay, startOfDay, startOfWeek, subDays } from "date-fns";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { listVisibleTo } from "@/server/access";
import { notHidden } from "@/server/hidden-events";
import { expandEvents, overlapsRange } from "@/lib/recurrence";

export const PERIODS = {
  "7": { days: 7, label: "7 Tage", bucket: "day" },
  "30": { days: 30, label: "30 Tage", bucket: "day" },
  "90": { days: 90, label: "90 Tage", bucket: "week" },
  "365": { days: 365, label: "1 Jahr", bucket: "week" },
} as const;
export type PeriodKey = keyof typeof PERIODS;
export const isPeriod = (v: unknown): v is PeriodKey => typeof v === "string" && v in PERIODS;

type Bucket = { start: Date; end: Date; label: string; long: string };

/** Zeitraster: Tage oder Wochen (Montag bis Sonntag), das letzte endet heute. */
function buckets(period: PeriodKey, now: Date, tr: Tr): Bucket[] {
  const p = PERIODS[period];
  const from = startOfDay(subDays(now, p.days - 1));
  const out: Bucket[] = [];
  if (p.bucket === "day") {
    for (let d = from; d <= now; d = addDays(d, 1))
      out.push({ start: d, end: endOfDay(d), label: tr.fmt(d, "d.M."), long: tr.fmt(d, "EEEE, d. MMMM") });
  } else {
    for (let w = startOfWeek(from, { weekStartsOn: 1 }); w <= now; w = addWeeks(w, 1)) {
      const end = endOfDay(addDays(w, 6));
      out.push({ start: w, end, label: tr.fmt(w, "d.M."), long: tr("Woche ab {date}", { date: tr.fmt(w, "d. MMMM") }) });
    }
  }
  return out;
}

/** Datumswert (@db.Date, UTC-Mitternacht) als lokaler Tag */
const localDay = (d: Date) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const STATUS = { OFFEN: "Offen", IN_ARBEIT: "In Arbeit", ERLEDIGT: "Erledigt" } as const;
const PRIORITY = { HOCH: "Hoch", MITTEL: "Mittel", NIEDRIG: "Niedrig" } as const;

export type Series = { label: string; long: string; values: number[] };

/** Termin-Filter der Auswertung: eigene (Organisator), eingeladen (Teilnehmer), öffentliche. */
export const EVENT_FILTERS = [
  { key: "meine", label: "Meine" },
  { key: "teilnehmer", label: "Teilnehmer" },
  { key: "oeffentlich", label: "Öffentlich" },
] as const;
export type EventFilter = (typeof EVENT_FILTERS)[number]["key"];
export function parseEventFilter(v: unknown): Set<EventFilter> {
  const keys = typeof v === "string" ? v.split(",") : [];
  const set = new Set(EVENT_FILTERS.map((f) => f.key).filter((k) => keys.includes(k)));
  return set.size ? set : new Set<EventFilter>(["meine", "teilnehmer"]);
}

/** Auswertungen für einen Nutzer: nur seine eigenen Aufgaben und Termine. */
export async function userStats(user: Actor, period: PeriodKey, eventFilter: Set<EventFilter> = new Set(["meine", "teilnehmer"])) {
  const tr = await getT();
  const now = new Date();
  const bs = buckets(period, now, tr);
  // Zeitraum = genau die Abschnitte der Diagramme: vom ersten Abschnitt bis Ende heute.
  // (Vorher begannen Termine erst bei „heute minus N Tage“, die Wochen-Abschnitte aber am Montag davor.)
  const from = bs[0].start;
  const to = endOfDay(now);
  const inBucket = (d: Date | null) => (d ? bs.findIndex((b) => d >= b.start && d <= b.end) : -1);

  let tasks = null;
  if (can(user, "aufgaben.sehen")) {
    const todos = await db.todo.findMany({
      // Nur die eigenen Aufgaben: mir zugewiesen, oder ohne Zuständige und von mir angelegt
      // bzw. in meiner eigenen Liste. Das Recht „alle sehen“ (Admin) zählt hier bewusst nicht.
      where: {
        list: listVisibleTo(user.id),
        OR: [
          { assignees: { some: { userId: user.id } } },
          { assignees: { none: {} }, OR: [{ createdById: user.id }, { list: { ownerId: user.id } }] },
        ],
      },
      select: { status: true, priority: true, createdAt: true, completedAt: true, dueDate: true },
    });
    const created = bs.map(() => 0);
    const done = bs.map(() => 0);
    for (const t of todos) {
      const c = inBucket(t.createdAt);
      if (c >= 0) created[c]++;
      const d = t.status === "ERLEDIGT" ? inBucket(t.completedAt) : -1;
      if (d >= 0) done[d]++;
    }
    // Überfällig am Ende jedes Abschnitts: fällig vorher, angelegt vorher, noch nicht erledigt
    const overdue = bs.map((b) => {
      const at = b.end < now ? b.end : now;
      const today = startOfDay(at);
      return todos.filter(
        (t) =>
          t.dueDate &&
          localDay(t.dueDate) < today &&
          t.createdAt <= at &&
          !(t.status === "ERLEDIGT" && t.completedAt && t.completedAt <= at),
      ).length;
    });
    const open = todos.filter((t) => t.status !== "ERLEDIGT");
    tasks = {
      createdTotal: created.reduce((a, b) => a + b, 0),
      doneTotal: done.reduce((a, b) => a + b, 0),
      overdueNow: overdue.at(-1) ?? 0,
      flow: [
        { label: tr("Erledigt"), values: done },
        { label: tr("Neu"), values: created },
      ],
      overdue,
      byStatus: (Object.keys(STATUS) as (keyof typeof STATUS)[]).map((k) => ({
        label: tr(STATUS[k]),
        value: todos.filter((t) => t.status === k).length,
      })),
      byPriority: (Object.keys(PRIORITY) as (keyof typeof PRIORITY)[]).map((k) => ({
        label: tr(PRIORITY[k]),
        value: open.filter((t) => t.priority === k).length,
      })),
    };
  }

  // Termine, an denen ich beteiligt bin (eigene oder eingeladen), ohne ausgeblendete.
  // Gezählt wird jedes Vorkommen, das im Zeitraum BEGINNT – auch die restlichen von heute.
  // Mehrtägige Termine, die vorher begonnen haben, zählen nicht noch einmal.
  const events = expandEvents(
    await db.event.findMany({
      where: {
        AND: [
          {
            OR: [
              ...(eventFilter.has("meine") ? [{ ownerId: user.id }] : []),
              ...(eventFilter.has("teilnehmer") ? [{ ownerId: { not: user.id }, shares: { some: { userId: user.id } } }] : []),
              // Öffentliche Termine anderer, bei denen ich nicht eingeladen bin
              ...(eventFilter.has("oeffentlich") ? [{ isPublic: true, ownerId: { not: user.id }, shares: { none: { userId: user.id } } }] : []),
            ],
          },
          await notHidden(user.id),
          overlapsRange(from, to),
        ],
      },
    }),
    from,
    to,
  ).filter((e) => e.start >= from && e.start <= to);
  const perWeekday = WEEKDAYS.map(() => 0);
  for (const e of events) perWeekday[(e.start.getDay() + 6) % 7]++;
  const perBucket = bs.map(() => 0);
  for (const e of events) {
    const i = inBucket(e.start);
    if (i >= 0) perBucket[i]++;
  }

  return {
    labels: bs.map((b) => b.label),
    longLabels: bs.map((b) => b.long),
    bucket: PERIODS[period].bucket,
    tasks,
    events: { total: events.length, flow: perBucket, byWeekday: WEEKDAYS.map((label, i) => ({ label: tr(label), value: perWeekday[i] })) },
  };
}

/** Admin-Auswertungen aus dem Protokoll und der Dokumentablage. */
export async function adminStats(period: PeriodKey) {
  const tr = await getT();
  const now = new Date();
  const bs = buckets(period, now, tr);
  const logs = await db.activityLog.findMany({
    where: { createdAt: { gte: bs[0].start } },
    select: { createdAt: true, action: true, userId: true },
  });
  const logins = bs.map(() => 0);
  const failed = bs.map(() => 0);
  const changes = bs.map(() => 0);
  const active = new Set<string>();
  for (const l of logs) {
    const i = bs.findIndex((b) => l.createdAt >= b.start && l.createdAt <= b.end);
    if (i < 0) continue;
    if (l.action === "anmeldung") logins[i]++;
    else if (l.action === "anmeldung_fehlgeschlagen") failed[i]++;
    else if (l.action !== "abgemeldet") changes[i]++;
    if (l.userId) active.add(l.userId);
  }

  // Speicher nach oberstem Ordner (Vorlagen gesammelt)
  const [docs, folders] = await Promise.all([
    db.document.findMany({ select: { size: true, isTemplate: true, folderId: true } }),
    db.folder.findMany({ select: { id: true, name: true, parentId: true } }),
  ]);
  const fById = new Map(folders.map((f) => [f.id, f]));
  const topName = (id: string | null) => {
    let f = id ? fById.get(id) : undefined;
    while (f?.parentId && fById.has(f.parentId)) f = fById.get(f.parentId);
    return f?.name;
  };
  const byTop = new Map<string, { size: number; count: number }>();
  for (const d of docs) {
    const top = d.isTemplate ? tr("Vorlagen") : topName(d.folderId) || tr("Ohne Ordner");
    const cur = byTop.get(top) ?? { size: 0, count: 0 };
    cur.size += d.size;
    cur.count += 1;
    byTop.set(top, cur);
  }
  const storage = [...byTop.entries()]
    .map(([label, v]) => ({ label, value: v.size, count: v.count }))
    .sort((a, b) => b.value - a.value);
  const top = storage.slice(0, 7);
  const rest = storage.slice(7);
  if (rest.length)
    top.push({
      label: tr("Sonstige ({length})", { length: rest.length }),
      value: rest.reduce((a, b) => a + b.value, 0),
      count: rest.reduce((a, b) => a + b.count, 0),
    });

  return {
    labels: bs.map((b) => b.label),
    longLabels: bs.map((b) => b.long),
    activity: [
      { label: tr("Änderungen"), values: changes },
      { label: tr("Anmeldungen"), values: logins },
    ],
    failedTotal: failed.reduce((a, b) => a + b, 0),
    activeUsers: active.size,
    loginsTotal: logins.reduce((a, b) => a + b, 0),
    changesTotal: changes.reduce((a, b) => a + b, 0),
    storage: top,
    storageTotal: storage.reduce((a, b) => a + b.value, 0),
  };
}
