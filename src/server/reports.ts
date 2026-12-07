import "server-only";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  getISOWeek,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
} from "date-fns";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { canSee, canSeeDocument, canSeeEvent } from "@/server/access";
import { notHidden } from "@/server/hidden-events";
import { expandEvents, overlapsRange } from "@/lib/recurrence";
import { CATEGORIES } from "@/lib/categories";
import { getT } from "@/server/i18n";
import type { Tr } from "@/lib/i18n";
import {
  EVENT_ROLES,
  FIXED_DATE_LABEL,
  GROUPINGS,
  SOURCES,
  TASK_DATES,
  TASK_PRIORITY,
  TASK_STATUS,
  TIME_GROUPS,
  TIME_RANGES,
  type ReportParams,
  type ReportResult,
  type ReportRow,
} from "@/lib/reports";

/** Datumswert (@db.Date, UTC-Mitternacht) als lokaler Tag */
const localDay = (d: Date) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const parseDay = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** Zeitraum der Auswertung; null = offen (ohne Grenze) */
function rangeOf(p: ReportParams, now: Date): { from: Date | null; to: Date | null } {
  const today = startOfDay(now);
  switch (p.zeit) {
    case "7":
    case "30":
    case "90":
    case "365":
      return { from: subDays(today, Number(p.zeit) - 1), to: endOfDay(now) };
    case "n7":
    case "n30":
      return { from: today, to: endOfDay(addDays(today, Number(p.zeit.slice(1)) - 1)) };
    case "eigen":
      return { from: p.von ? parseDay(p.von) : null, to: p.bis ? endOfDay(parseDay(p.bis)) : null };
    default:
      return { from: null, to: null };
  }
}

const inRange = (d: Date | null, r: { from: Date | null; to: Date | null }) =>
  !!d && (!r.from || d >= r.from) && (!r.to || d <= r.to);

type Unit = "tag" | "woche" | "monat";
const MAX_BUCKETS = 400;

/** Zeitachse vom ersten bis zum letzten Datum (Tage, Wochen ab Montag oder Monate) */
function timeBuckets(unit: Unit, from: Date, to: Date, tr: Tr) {
  const startOf = (d: Date) =>
    unit === "tag" ? startOfDay(d) : unit === "woche" ? startOfWeek(d, { weekStartsOn: 1 }) : startOfMonth(d);
  const next = (d: Date) => (unit === "tag" ? addDays(d, 1) : unit === "woche" ? addWeeks(d, 1) : addMonths(d, 1));
  const out: { start: Date; key: string; label: string; short: string }[] = [];
  for (let d = startOf(from); d <= to && out.length <= MAX_BUCKETS; d = next(d)) {
    const label =
      unit === "tag"
        ? tr.fmt(d, "EEE, d.M.yy")
        : unit === "woche"
          ? tr("KW {n} ({date})", { n: getISOWeek(d), date: tr.fmt(d, "d.M.yy") })
          : tr.fmt(d, "MMMM yyyy");
    const short = unit === "tag" ? tr.fmt(d, "d.M.") : unit === "woche" ? tr("KW {n}", { n: getISOWeek(d) }) : tr.fmt(d, "MMM yy");
    out.push({ start: d, key: d.toISOString(), label, short });
  }
  return { buckets: out, keyOf: (d: Date) => startOf(d).toISOString() };
}

/** Zählt Einträge je Gruppe. Ein Eintrag kann mehreren Gruppen angehören (z. B. mehrere Zuständige). */
class Counter {
  map = new Map<string, { label: string; value: number }>();
  add(key: string, label: string, value = 1) {
    const cur = this.map.get(key);
    if (cur) cur.value += value;
    else this.map.set(key, { label, value });
  }
  /** feste Reihenfolge (auch Nullwerte), sonst nach Wert absteigend */
  rows(order?: { key: string; label: string }[]): ReportRow[] {
    if (order) {
      const known = order.map((o) => ({ key: o.key, label: o.label, value: this.map.get(o.key)?.value ?? 0 }));
      const rest = [...this.map].filter(([k]) => !order.some((o) => o.key === k));
      return [...known, ...rest.map(([key, v]) => ({ key, ...v }))];
    }
    return [...this.map]
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "de"));
  }
}

const NONE_KEY = "__ohne__";

/** Auswahllisten für den Baukasten (nur, was der Nutzer sehen darf) */
export async function reportOptions(user: Actor) {
  const [persons, lists, rooms] = await Promise.all([
    db.user.findMany({ where: { banned: false }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    can(user, "aufgaben.sehen")
      ? db.todoList.findMany({ where: canSee(user, "aufgaben"), select: { id: true, name: true }, orderBy: { name: "asc" } })
      : [],
    can(user, "kalender.sehen") ? db.room.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
  ]);
  return {
    sources: SOURCES.filter((s) => can(user, s.perm)).map((s) => s.key),
    persons: persons.map((p) => ({ id: p.id, name: p.id === user.id ? `${p.name}` : p.name })),
    lists,
    rooms,
    categories: CATEGORIES.map((c) => ({ value: c.value, label: c.label })),
  };
}
export type ReportOptions = Awaited<ReturnType<typeof reportOptions>>;

export async function runReport(user: Actor, p: ReportParams): Promise<ReportResult> {
  const tr = await getT();
  const now = new Date();
  const range = rangeOf(p, now);
  const notes: string[] = [];

  const users = await db.user.findMany({ select: { id: true, name: true } });
  const nameOf = new Map(users.map((u) => [u.id, u.name]));
  const personName = (id: string) => nameOf.get(id) ?? tr("Unbekannt");

  // Gemeinsame Zeit-Gruppierung: Einträge mit Datum auf die Achse, ohne Datum in „Ohne Datum“
  const isTime = TIME_GROUPS.includes(p.nach);
  const counter = new Counter();
  let order: { key: string; label: string }[] | undefined;
  let total = 0;
  let unit: "count" | "bytes" = "count";

  /** Datum eines Eintrags in die Zeitachse aufnehmen (die Achse wird am Ende gebaut) */
  const timeItems: { date: Date | null; value: number }[] = [];
  const addTime = (date: Date | null, value = 1) => timeItems.push({ date, value });

  const source = SOURCES.find((s) => s.key === p.q)!;
  if (!can(user, source.perm)) {
    return empty(tr, tr("Dafür fehlt dir das Recht."));
  }

  if (p.q === "aufgaben") {
    const statusDb = p.status ? TASK_STATUS.filter((s) => p.status!.split(",").includes(s.key)).map((s) => s.db) : null;
    const prioDb = p.prio ? TASK_PRIORITY.filter((s) => p.prio!.split(",").includes(s.key)).map((s) => s.db) : null;
    const who =
      p.wer === "ich"
        ? {
            OR: [
              { assignees: { some: { userId: user.id } } },
              { assignees: { none: {} }, OR: [{ createdById: user.id }, { list: { ownerId: user.id } }] },
            ],
          }
        : p.wer === "alle"
          ? {}
          : { assignees: { some: { userId: p.wer } } };
    const todos = await db.todo.findMany({
      where: {
        AND: [
          { list: canSee(user, "aufgaben") },
          who,
          statusDb ? { status: { in: statusDb } } : {},
          prioDb ? { priority: { in: prioDb } } : {},
          p.liste ? { listId: p.liste } : {},
        ],
      },
      select: {
        status: true,
        priority: true,
        createdAt: true,
        completedAt: true,
        dueDate: true,
        createdById: true,
        list: { select: { id: true, name: true } },
        assignees: { select: { userId: true } },
      },
    });
    const today = startOfDay(now);
    const weekEnd = endOfDay(addDays(today, 6 - ((today.getDay() + 6) % 7)));
    const dateOf = (t: (typeof todos)[number]) =>
      p.bezug === "faellig"
        ? t.dueDate && localDay(t.dueDate)
        : p.bezug === "erledigt"
          ? t.status === "ERLEDIGT" ? t.completedAt : null
          : t.createdAt;
    const hasRange = range.from || range.to;
    let multi = false;
    for (const t of todos) {
      const due = t.dueDate ? localDay(t.dueDate) : null;
      if (p.ueber && !(due && due < today && t.status !== "ERLEDIGT")) continue;
      const d = dateOf(t);
      if (hasRange && !inRange(d, range)) continue;
      total++;
      switch (p.nach) {
        case "status":
          counter.add(t.status, "");
          break;
        case "prioritaet":
          counter.add(t.priority, "");
          break;
        case "person":
          if (!t.assignees.length) counter.add(NONE_KEY, tr("Ohne Zuständige"));
          for (const a of t.assignees) counter.add(a.userId, personName(a.userId));
          if (t.assignees.length > 1) multi = true;
          break;
        case "liste":
          counter.add(t.list.id, t.list.name);
          break;
        case "ersteller":
          counter.add(t.createdById, personName(t.createdById));
          break;
        case "faelligkeit":
          counter.add(
            !due ? "ohne" : t.status === "ERLEDIGT" ? "erledigt" : due < today ? "ueber" : due.getTime() === today.getTime() ? "heute" : due <= weekEnd ? "woche" : "spaeter",
            "",
          );
          break;
        default:
          if (isTime) addTime(d ?? null);
      }
    }
    // Ausgefilterte Status/Prioritäten nicht als leere Zeile zeigen
    if (p.nach === "status")
      order = TASK_STATUS.filter((s) => !statusDb || statusDb.includes(s.db)).map((s) => ({ key: s.db, label: tr(s.label) }));
    if (p.nach === "prioritaet")
      order = TASK_PRIORITY.filter((s) => !prioDb || prioDb.includes(s.db)).map((s) => ({ key: s.db, label: tr(s.label) }));
    if (p.nach === "faelligkeit")
      order = [
        { key: "ueber", label: tr("Überfällig") },
        { key: "heute", label: tr("Heute fällig") },
        { key: "woche", label: tr("Diese Woche") },
        { key: "spaeter", label: tr("Später") },
        { key: "ohne", label: tr("Ohne Fälligkeit") },
        { key: "erledigt", label: tr("Erledigt") },
      ];
    if (multi) notes.push(tr("Aufgaben mit mehreren Zuständigen zählen bei jeder Person, die Summe kann daher größer sein als die Gesamtzahl."));
    if (hasRange && p.bezug === "faellig") notes.push(tr("Aufgaben ohne Fälligkeitsdatum sind nicht enthalten."));
    if (hasRange && p.bezug === "erledigt") notes.push(tr("Nur erledigte Aufgaben haben ein Erledigt-Datum."));
  }

  if (p.q === "termine") {
    const roles = new Set((p.rolle ?? "").split(","));
    const who =
      p.wer === "ich"
        ? {
            OR: [
              ...(roles.has("meine") ? [{ ownerId: user.id }] : []),
              ...(roles.has("teilnehmer") ? [{ ownerId: { not: user.id }, shares: { some: { userId: user.id } } }] : []),
              ...(roles.has("oeffentlich") ? [{ isPublic: true, ownerId: { not: user.id }, shares: { none: { userId: user.id } } }] : []),
            ],
          }
        : p.wer === "alle"
          ? {}
          : { OR: [{ ownerId: p.wer }, { shares: { some: { userId: p.wer } } }] };
    const base = {
      AND: [
        canSeeEvent(user),
        who,
        await notHidden(user.id),
        p.kat ? { category: p.kat === "ohne" ? null : p.kat } : {},
        p.raum ? { roomId: p.raum } : {},
      ],
    };
    // Serien werden in einzelne Vorkommen aufgelöst; dafür braucht es feste Grenzen.
    let from = range.from;
    let to = range.to;
    if (!from) {
      const first = await db.event.findFirst({ where: base, orderBy: { start: "asc" }, select: { start: true } });
      from = startOfDay(first?.start ?? now);
    }
    if (!to) {
      to = endOfDay(addDays(now, 365));
      notes.push(tr("Ohne Enddatum zählen Termine bis ein Jahr ab heute, Serien einzeln."));
    } else notes.push(tr("Serien zählen mit jedem Termin im Zeitraum einzeln."));
    const rooms = p.nach === "raum" ? await db.room.findMany({ select: { id: true, name: true } }) : [];
    const roomName = new Map(rooms.map((r) => [r.id, r.name]));
    const events = expandEvents(
      await db.event.findMany({
        where: { AND: [base, overlapsRange(from, to)] },
        select: { id: true, start: true, end: true, allDay: true, recurrence: true, recurrenceUntil: true, category: true, roomId: true, ownerId: true },
      }),
      from,
      to,
    ).filter((e) => e.start >= from && e.start <= to);
    for (const e of events) {
      total++;
      switch (p.nach) {
        case "kategorie": {
          const c = CATEGORIES.find((x) => x.value === e.category);
          counter.add(c?.value ?? NONE_KEY, "");
          break;
        }
        case "raum":
          counter.add(e.roomId ?? NONE_KEY, e.roomId ? roomName.get(e.roomId) ?? tr("Unbekannt") : tr("Ohne Raum"));
          break;
        case "wochentag":
          counter.add(String((e.start.getDay() + 6) % 7), "");
          break;
        case "uhrzeit": {
          const h = e.start.getHours();
          counter.add(e.allDay ? "ganztag" : h < 12 ? "vormittag" : h < 14 ? "mittag" : h < 18 ? "nachmittag" : "abend", "");
          break;
        }
        case "organisator":
          counter.add(e.ownerId, personName(e.ownerId));
          break;
        default:
          if (isTime) addTime(e.start);
      }
    }
    if (p.nach === "kategorie")
      order = [...CATEGORIES.map((c) => ({ key: c.value as string, label: tr(c.label) })), { key: NONE_KEY, label: tr("Ohne Kategorie") }];
    if (p.nach === "wochentag")
      order = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"].map((d, i) => ({ key: String(i), label: tr(d) }));
    if (p.nach === "uhrzeit")
      order = [
        { key: "ganztag", label: tr("Ganztägig") },
        { key: "vormittag", label: tr("Vormittag (bis 12 Uhr)") },
        { key: "mittag", label: tr("Mittag (12–14 Uhr)") },
        { key: "nachmittag", label: tr("Nachmittag (14–18 Uhr)") },
        { key: "abend", label: tr("Abend (ab 18 Uhr)") },
      ];
    // Zeitachse bei Terminen über den ganzen gewählten Zeitraum
    if (isTime) {
      range.from = from;
      range.to = to;
    }
  }

  if (p.q === "kontakte") {
    const contacts = await db.contact.findMany({
      where: { AND: [canSee(user, "kontakte"), p.wer === "alle" ? {} : { ownerId: p.wer === "ich" ? user.id : p.wer }] },
      select: { city: true, company: true, ownerId: true, createdAt: true, favoritedBy: { where: { userId: user.id }, select: { userId: true } } },
    });
    const hasRange = range.from || range.to;
    // Ort/Firma ohne Unterschied in Groß-/Kleinschreibung und Leerzeichen zusammenfassen
    const norm = (s: string | null) => s?.replace(/\s+/g, " ").trim() ?? "";
    for (const c of contacts) {
      if (hasRange && !inRange(c.createdAt, range)) continue;
      total++;
      switch (p.nach) {
        case "ort": {
          const v = norm(c.city);
          counter.add(v ? v.toLowerCase() : NONE_KEY, v || tr("Ohne Ort"));
          break;
        }
        case "firma": {
          const v = norm(c.company);
          counter.add(v ? v.toLowerCase() : NONE_KEY, v || tr("Ohne Firma"));
          break;
        }
        case "favorit":
          // Favoriten sind persönlich: zählt, ob ich den Kontakt markiert habe
          counter.add(c.favoritedBy.length > 0 ? "ja" : "nein", "");
          break;
        case "besitzer":
          counter.add(c.ownerId, personName(c.ownerId));
          break;
        default:
          if (isTime) addTime(c.createdAt);
      }
    }
    if (p.nach === "favorit")
      order = [
        { key: "ja", label: tr("Favorit") },
        { key: "nein", label: tr("Kein Favorit") },
      ];
  }

  if (p.q === "dokumente") {
    const bySize = p.wert === "groesse";
    if (bySize) unit = "bytes";
    const [docs, folders] = await Promise.all([
      db.document.findMany({
        where: { AND: [canSeeDocument(user), p.wer === "alle" ? {} : { ownerId: p.wer === "ich" ? user.id : p.wer }] },
        select: { size: true, mimeType: true, name: true, folderId: true, isTemplate: true, forAll: true, ownerId: true, createdAt: true },
      }),
      p.nach === "ordner" ? db.folder.findMany({ select: { id: true, name: true, parentId: true } }) : [],
    ]);
    const fById = new Map(folders.map((f) => [f.id, f]));
    const top = (id: string | null) => {
      let f = id ? fById.get(id) : undefined;
      while (f?.parentId && fById.has(f.parentId)) f = fById.get(f.parentId);
      return f;
    };
    const hasRange = range.from || range.to;
    for (const d of docs) {
      if (hasRange && !inRange(d.createdAt, range)) continue;
      const v = bySize ? d.size : 1;
      total += v;
      switch (p.nach) {
        case "typ": {
          const t = fileKind(d.mimeType);
          counter.add(t, tr(t), v);
          break;
        }
        case "ordner": {
          if (d.isTemplate) counter.add("__vorlagen__", tr("Vorlagen"), v);
          else if (d.forAll) counter.add("__fueralle__", tr("Für alle"), v);
          else {
            const f = top(d.folderId);
            counter.add(f?.id ?? NONE_KEY, f?.name ?? tr("Ohne Ordner"), v);
          }
          break;
        }
        case "besitzer":
          counter.add(d.ownerId, personName(d.ownerId), v);
          break;
        default:
          if (isTime) addTime(d.createdAt, v);
      }
    }
    if (p.nach === "ordner") notes.push(tr("Unterordner zählen beim obersten Ordner."));
  }

  // Zeitachse bauen
  let rows: ReportRow[];
  if (isTime) {
    const dates = timeItems.flatMap((i) => (i.date ? [i.date] : []));
    const from = range.from ?? (dates.length ? new Date(Math.min(...dates.map(Number))) : now);
    const to = range.to ?? (dates.length ? new Date(Math.max(...dates.map(Number))) : now);
    let u = p.nach as Unit;
    let axis = timeBuckets(u, from, to, tr);
    while (axis.buckets.length > MAX_BUCKETS && u !== "monat") {
      u = u === "tag" ? "woche" : "monat";
      axis = timeBuckets(u, from, to, tr);
      notes.push(tr("Zu viele Abschnitte, daher nach {unit} gruppiert.", { unit: tr(u === "woche" ? "Woche|Einheit" : "Monat|Einheit") }));
    }
    const t = new Counter();
    for (const b of axis.buckets) t.add(b.key, b.label, 0);
    let undated = 0;
    for (const i of timeItems) {
      if (!i.date) undated += i.value;
      else if (t.map.has(axis.keyOf(i.date))) t.add(axis.keyOf(i.date), "", i.value);
    }
    const shortOf = new Map(axis.buckets.map((b) => [b.key, b.short]));
    rows = [...t.map].map(([key, v]) => ({ key, ...v, short: shortOf.get(key) }));
    if (undated) rows.push({ key: NONE_KEY, label: tr("Ohne Datum"), value: undated });
  } else if (p.nach === "keine") {
    rows = [{ key: "gesamt", label: tr("Gesamt"), value: total }];
  } else {
    rows = counter.rows(order);
    // Beschriftungen für feste Gruppen nachtragen
    for (const r of rows) if (!r.label) r.label = order?.find((o) => o.key === r.key)?.label ?? r.key;
  }

  const group = GROUPINGS[p.q].find((g) => g.key === p.nach);
  const groupLabel = tr(group?.label ?? "");
  const what = tr(source.label);
  // Namen von Liste und Raum für die Beschreibung (auch im exportierten Bild)
  const extra: string[] = [];
  if (p.liste) extra.push(`${tr("Liste")}: ${(await db.todoList.findFirst({ where: { AND: [{ id: p.liste }, canSee(user, "aufgaben")] }, select: { name: true } }))?.name ?? "?"}`);
  if (p.raum) extra.push(`${tr("Raum")}: ${(await db.room.findUnique({ where: { id: p.raum }, select: { name: true } }))?.name ?? "?"}`);
  return {
    title: p.nach === "keine" ? tr("{was} gesamt", { was: what }) : tr("{was} nach {nach}", { was: what, nach: inSentence(tr(group?.title ?? group?.label ?? ""), tr) }),
    subtitle: [describeReport(p, tr, personName), ...extra].join(" · "),
    groupLabel: p.nach === "keine" ? "" : groupLabel,
    valueLabel: unit === "bytes" ? tr("Größe") : tr("Anzahl"),
    unit,
    rows,
    total,
    time: isTime,
    notes,
  };
}

/** Englisch im Satz klein: „Tasks by status“ (Deutsch bleibt, Nomen groß) */
const inSentence = (s: string, tr: Tr) => (tr.locale === "en" ? s.charAt(0).toLowerCase() + s.slice(1) : s);

function empty(tr: Tr, note: string): ReportResult {
  return { title: "", subtitle: "", groupLabel: "", valueLabel: tr("Anzahl"), unit: "count", rows: [], total: 0, time: false, notes: [note] };
}

/** Dateiart für die Gruppierung „Dateityp“ */
function fileKind(mime: string) {
  if (mime === "application/pdf") return "PDF";
  if (mime.startsWith("image/")) return "Bild";
  if (mime.includes("wordprocessing") || mime === "application/msword" || mime.includes("opendocument.text") || mime === "application/rtf") return "Textdokument";
  if (mime.includes("spreadsheet") || mime === "application/vnd.ms-excel" || mime === "text/csv") return "Tabelle";
  if (mime.includes("presentation") || mime.includes("powerpoint")) return "Präsentation";
  if (mime.startsWith("text/")) return "Text";
  return "Sonstige";
}

/** Kurzbeschreibung der Einstellungen, z. B. „Alle · Letzte 30 Tage (fällig) · Status: Offen“ */
export function describeReport(p: ReportParams, tr: Tr, personName: (id: string) => string) {
  const parts: string[] = [];
  parts.push(p.wer === "ich" ? tr("Meine") : p.wer === "alle" ? tr("Alle Nutzer") : personName(p.wer));
  const dateLabel = p.q === "aufgaben" ? TASK_DATES.find((d) => d.key === p.bezug)?.label ?? "" : FIXED_DATE_LABEL[p.q];
  let time = tr(TIME_RANGES.find((t) => t.key === p.zeit)?.label ?? "");
  if (p.zeit === "eigen") {
    const f = (s?: string) => (s ? tr.fmt(parseDay(s), "d.M.yyyy") : "…");
    time = `${f(p.von)} – ${f(p.bis)}`;
  }
  parts.push(p.zeit === "alle" ? time : `${time} (${tr(dateLabel).toLowerCase()})`);
  if (p.status) parts.push(`${tr("Status")}: ${TASK_STATUS.filter((s) => p.status!.includes(s.key)).map((s) => tr(s.label)).join(", ")}`);
  if (p.prio) parts.push(`${tr("Priorität")}: ${TASK_PRIORITY.filter((s) => p.prio!.includes(s.key)).map((s) => tr(s.label)).join(", ")}`);
  if (p.ueber) parts.push(tr("nur überfällige"));
  if (p.q === "termine" && p.wer === "ich" && p.rolle)
    parts.push(EVENT_ROLES.filter((r) => p.rolle!.split(",").includes(r.key)).map((r) => tr(r.label)).join(", "));
  if (p.kat) parts.push(`${tr("Kategorie")}: ${p.kat === "ohne" ? tr("Ohne Kategorie") : tr(CATEGORIES.find((c) => c.value === p.kat)?.label ?? p.kat)}`);
  if (p.q === "dokumente") parts.push(p.wert === "groesse" ? tr("Speicherplatz") : tr("Anzahl Dateien"));
  return parts.join(" · ");
}
