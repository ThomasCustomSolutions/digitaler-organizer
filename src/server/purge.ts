import "server-only";
import { db } from "@/lib/db";
import { storage } from "@/server/storage";
import { ACTIONS, type Action } from "@/server/activity";
import { versionKeys } from "@/server/documents";

/**
 * „Nutzer samt Daten und Spuren entfernen“ (Admin). Sammelt alles, was von bestimmten
 * Konten stammt oder sie betrifft, zeigt es als Vorschau und löscht danach nur, was der
 * Admin angehakt hat. Nicht angehakte eigene Einträge gehen beim Löschen des Kontos an
 * den Admin über, damit nichts ungewollt per Kaskade verschwindet.
 *
 * Schlüssel der Einträge (Checkbox-Werte):
 *   event:, contact:, list:, doc:, todo:, trash:  eigene Einträge der Konten
 *   fevent:, fcontact:, flist:, ftodo:, fdoc:     fremde Einträge, die die Konten bearbeitet haben
 *   minutes:<eventId>|<ISO>                        Vermerk „Protokoll erledigt von …“
 *   loggroup:<userId>                              alle Protokolleinträge des Kontos selbst
 *   log:<id>                                       Protokolleinträge anderer über die Konten
 */

export type PurgeItem = {
  key: string;
  label: string;
  detail?: string;
  /** Vorauswahl: true = wird gelöscht */
  checked: boolean;
};

export type PurgeSection = {
  id: string;
  title: string;
  note: string;
  items: PurgeItem[];
};

export type PurgeUser = {
  id: string;
  name: string;
  username: string | null;
  role: string;
  createdAt: Date;
  counts: {
    sessions: number;
    apiKeys: number;
    push: number;
    shares: number;
    assignments: number;
    folders: number;
    ownLogs: number;
    savedFilters: number;
    savedReports: number;
  };
};

export type PurgeData = Awaited<ReturnType<typeof collectPurge>>;

const CONTENT_AREAS = ["kalender", "kontakte", "aufgaben", "dokumente"];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const jsonLen = (v: unknown) => (Array.isArray(v) ? v.length : 0);

/** Namen, unter denen ein Konto im Protokoll auftauchen kann (Anzeigename, Benutzername, E-Mail). */
function namesOf(u: { name: string; username: string | null; email: string; firstName: string; lastName: string }) {
  return [...new Set([u.name, u.username ?? "", u.email, [u.firstName, u.lastName].join(" ").trim()].map((s) => s.trim()).filter((s) => s.length >= 2))];
}

/** Sammelt alle Daten und Spuren der Konten. Grundlage für Vorschau, Sicherung und Löschen. */
export async function collectPurge(userIds: string[], adminId: string) {
  const ids = [...new Set(userIds)].filter((id) => id !== adminId);
  // Das Eigentümer-Konto lässt sich nie bereinigen (siehe src/server/owner.ts)
  const users = await db.user.findMany({ where: { id: { in: ids }, isOwner: false }, orderBy: { name: "asc" } });
  const uid = users.map((u) => u.id);
  const nameById = new Map(users.map((u) => [u.id, u.name]));
  const allNames = users.flatMap(namesOf);

  const [events, contacts, lists, docs, folders, trash, foreignTodos] = await Promise.all([
    db.event.findMany({ where: { ownerId: { in: uid } }, orderBy: { start: "asc" } }),
    db.contact.findMany({ where: { ownerId: { in: uid } }, orderBy: { lastName: "asc" } }),
    db.todoList.findMany({
      where: { ownerId: { in: uid } },
      include: { todos: { select: { id: true, title: true, createdById: true } } },
      orderBy: { name: "asc" },
    }),
    db.document.findMany({
      where: { ownerId: { in: uid } },
      select: { id: true, name: true, ownerId: true, size: true, storageKey: true, forAll: true, isTemplate: true, createdAt: true },
      orderBy: { name: "asc" },
    }),
    db.folder.findMany({ where: { ownerId: { in: uid } }, select: { id: true, name: true, ownerId: true } }),
    db.todoListTrash.findMany({ where: { ownerId: { in: uid } }, select: { id: true, name: true, ownerId: true, deletedAt: true } }),
    // Aufgaben der Konten in Listen anderer
    db.todo.findMany({
      where: { createdById: { in: uid }, list: { ownerId: { notIn: uid } } },
      include: { list: { select: { name: true, owner: { select: { name: true } } } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const ownIds = new Set<string>([
    ...uid,
    ...events.map((e) => e.id),
    ...contacts.map((c) => c.id),
    ...lists.map((l) => l.id),
    ...lists.flatMap((l) => l.todos.map((t) => t.id)),
    ...docs.map((d) => d.id),
    ...folders.map((f) => f.id),
    ...foreignTodos.map((t) => t.id),
  ]);

  // Protokoll: Einträge der Konten selbst (auch fehlgeschlagene Anmeldungen unter ihrem Namen)
  const ownLogs = await db.activityLog.findMany({
    where: {
      OR: [
        { userId: { in: uid } },
        ...(allNames.length ? [{ userId: null, actorName: { in: allNames, mode: "insensitive" as const } }] : []),
      ],
    },
    orderBy: { createdAt: "desc" },
  });
  const ownLogIds = new Set(ownLogs.map((l) => l.id));
  const ownLogsByUser = new Map<string, typeof ownLogs>();
  for (const u of users) {
    const names = namesOf(u).map((n) => n.toLowerCase());
    ownLogsByUser.set(
      u.id,
      ownLogs.filter((l) => l.userId === u.id || (!l.userId && names.includes(l.actorName.toLowerCase()))),
    );
  }

  // Fremde Einträge, die die Konten laut Protokoll angelegt oder bearbeitet haben
  const touchedIds = [
    ...new Set(
      ownLogs
        .filter((l) => l.userId && l.targetId && CONTENT_AREAS.includes(l.area) && l.action !== "geloescht" && !ownIds.has(l.targetId))
        .map((l) => l.targetId!),
    ),
  ];
  const lastTouch = new Map<string, { by: string; at: Date; action: string }>();
  for (const l of ownLogs)
    if (l.targetId && !lastTouch.has(l.targetId))
      lastTouch.set(l.targetId, { by: nameById.get(l.userId ?? "") ?? l.actorName, at: l.createdAt, action: l.action });
  const [fEvents, fContacts, fLists, fTodos, fDocs] = touchedIds.length
    ? await Promise.all([
        db.event.findMany({ where: { id: { in: touchedIds } }, select: { id: true, title: true, start: true, owner: { select: { name: true } } } }),
        db.contact.findMany({ where: { id: { in: touchedIds } }, select: { id: true, firstName: true, lastName: true, company: true, owner: { select: { name: true } } } }),
        db.todoList.findMany({ where: { id: { in: touchedIds } }, select: { id: true, name: true, owner: { select: { name: true } } } }),
        db.todo.findMany({ where: { id: { in: touchedIds } }, select: { id: true, title: true, list: { select: { name: true, owner: { select: { name: true } } } } } }),
        db.document.findMany({ where: { id: { in: touchedIds } }, select: { id: true, name: true, owner: { select: { name: true } } } }),
      ])
    : [[], [], [], [], []];

  // Vermerke „Protokoll erledigt von …“ an Terminen anderer
  const minutes = allNames.length
    ? await db.eventMinutes.findMany({
        where: { doneBy: { in: allNames, mode: "insensitive" }, event: { ownerId: { notIn: uid } } },
        include: { event: { select: { title: true } } },
      })
    : [];

  // Protokolleinträge anderer (z. B. Admin), die die Konten oder ihre Einträge betreffen
  const wordRes = allNames.map((n) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(n)}($|[^\\p{L}\\p{N}])`, "iu"));
  const otherLogs = (
    await db.activityLog.findMany({
      where: {
        id: { notIn: [...ownLogIds] },
        OR: [
          { targetId: { in: [...ownIds] } },
          ...allNames.map((n) => ({ title: { contains: n, mode: "insensitive" as const } })),
          ...allNames.map((n) => ({ actorName: { contains: n, mode: "insensitive" as const } })),
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 2000,
    })
  ).filter(
    (l) =>
      (l.targetId && ownIds.has(l.targetId)) ||
      wordRes.some((re) => re.test(l.title) || re.test(l.actorName)),
  );

  const [sessions, apiKeys, push, eShares, cShares, lShares, dShares, assignments] = await Promise.all([
    db.session.groupBy({ by: ["userId"], where: { userId: { in: uid } }, _count: true }),
    db.apiKey.groupBy({ by: ["userId"], where: { userId: { in: uid } }, _count: true }),
    db.pushSubscription.groupBy({ by: ["userId"], where: { userId: { in: uid } }, _count: true }),
    db.eventShare.groupBy({ by: ["userId"], where: { userId: { in: uid } }, _count: true }),
    db.contactShare.groupBy({ by: ["userId"], where: { userId: { in: uid } }, _count: true }),
    db.todoListShare.groupBy({ by: ["userId"], where: { userId: { in: uid } }, _count: true }),
    db.documentShare.groupBy({ by: ["userId"], where: { userId: { in: uid } }, _count: true }),
    db.todoAssignee.groupBy({ by: ["userId"], where: { userId: { in: uid } }, _count: true }),
  ]);
  const cnt = (rows: { userId: string; _count: number }[], id: string) => rows.find((r) => r.userId === id)?._count ?? 0;

  const purgeUsers: PurgeUser[] = users.map((u) => ({
    id: u.id,
    name: u.name,
    username: u.username,
    role: u.role,
    createdAt: u.createdAt,
    counts: {
      sessions: cnt(sessions, u.id),
      apiKeys: cnt(apiKeys, u.id),
      push: cnt(push, u.id),
      shares: cnt(eShares, u.id) + cnt(cShares, u.id) + cnt(lShares, u.id) + cnt(dShares, u.id),
      assignments: cnt(assignments, u.id),
      folders: folders.filter((f) => f.ownerId === u.id).length,
      ownLogs: ownLogsByUser.get(u.id)?.length ?? 0,
      savedFilters: jsonLen(u.contactFilters),
      savedReports: jsonLen(u.savedReports),
    },
  }));

  return {
    users,
    purgeUsers,
    nameById,
    events,
    contacts,
    lists,
    docs,
    folders,
    trash,
    foreignTodos,
    ownLogsByUser,
    touched: { events: fEvents, contacts: fContacts, lists: fLists, todos: fTodos, docs: fDocs },
    lastTouch,
    minutes,
    otherLogs,
  };
}

type T = (key: string, vars?: Record<string, string | number>) => string;
type Fmt = (d: Date, pattern: string) => string;

/** Vorschau als Abschnitte mit Checkboxen. */
export function previewSections(d: PurgeData, tr: T, fmt: Fmt): PurgeSection[] {
  const who = (id: string) => d.nameById.get(id) ?? "";
  const touch = (id: string) => {
    const t = d.lastTouch.get(id);
    return t ? tr("zuletzt {action} von {name} am {date}", { action: tr(ACTIONS[t.action as Action] ?? t.action), name: t.by, date: fmt(t.at, "d.M.yyyy") }) : "";
  };
  const own = tr("Angehakt = wird gelöscht. Nicht angehakte Einträge gehen an dich über, wenn das Konto gelöscht wird.");
  const sections: PurgeSection[] = [
    {
      id: "termine",
      title: tr("Termine"),
      note: own,
      items: d.events.map((e) => ({
        key: `event:${e.id}`,
        label: e.title,
        detail: [who(e.ownerId), fmt(e.start, "d.M.yyyy HH:mm"), e.isPublic ? tr("öffentlich") : "", e.recurrence ? tr("Serie") : ""].filter(Boolean).join(" · "),
        checked: true,
      })),
    },
    {
      id: "kontakte",
      title: tr("Kontakte"),
      note: own,
      items: d.contacts.map((c) => ({
        key: `contact:${c.id}`,
        label: [c.firstName, c.lastName].filter(Boolean).join(" "),
        detail: [who(c.ownerId), c.company ?? ""].filter(Boolean).join(" · "),
        checked: true,
      })),
    },
    {
      id: "listen",
      title: tr("Aufgabenlisten (mit allen Aufgaben darin)"),
      note: own,
      items: d.lists.map((l) => {
        const others = l.todos.filter((t) => t.createdById !== l.ownerId).length;
        return {
          key: `list:${l.id}`,
          label: l.name,
          detail: [
            who(l.ownerId),
            tr("{n} Aufgaben", { n: l.todos.length }),
            others ? tr("davon {n} von anderen angelegt", { n: others }) : "",
            l.todos.slice(0, 6).map((t) => t.title).join(", ") + (l.todos.length > 6 ? " …" : ""),
          ]
            .filter(Boolean)
            .join(" · "),
          checked: true,
        };
      }),
    },
    {
      id: "aufgaben",
      title: tr("Aufgaben in Listen anderer"),
      note: own,
      items: d.foreignTodos.map((t) => ({
        key: `todo:${t.id}`,
        label: t.title,
        detail: [who(t.createdById), tr("Liste „{name}“ von {owner}", { name: t.list.name, owner: t.list.owner.name })].join(" · "),
        checked: true,
      })),
    },
    {
      id: "dokumente",
      title: tr("Dokumente"),
      note: own,
      items: d.docs.map((doc) => ({
        key: `doc:${doc.id}`,
        label: doc.name,
        detail: [who(doc.ownerId), `${Math.max(1, Math.round(doc.size / 1024))} KB`, doc.forAll ? tr("Für alle") : "", doc.isTemplate ? tr("Vorlage") : ""]
          .filter(Boolean)
          .join(" · "),
        checked: true,
      })),
    },
    {
      id: "papierkorb",
      title: tr("Gelöschte Listen im Papierkorb"),
      note: tr("Werden mit dem Konto immer gelöscht."),
      items: d.trash.map((t) => ({ key: `trash:${t.id}`, label: t.name, detail: who(t.ownerId), checked: true })),
    },
    {
      id: "fremd",
      title: tr("Einträge anderer, die diese Konten angelegt oder bearbeitet haben"),
      note: tr("Gehören anderen (z. B. dir) und bleiben standardmäßig. Haken setzen, um sie ebenfalls zu löschen. Bitte vorher öffnen und prüfen."),
      items: [
        ...d.touched.events.map((e) => ({ key: `fevent:${e.id}`, label: e.title, detail: [tr("Termin"), tr("von {owner}", { owner: e.owner.name }), fmt(e.start, "d.M.yyyy"), touch(e.id)].join(" · "), checked: false })),
        ...d.touched.contacts.map((c) => ({ key: `fcontact:${c.id}`, label: [c.firstName, c.lastName].filter(Boolean).join(" "), detail: [tr("Kontakt"), tr("von {owner}", { owner: c.owner.name }), touch(c.id)].join(" · "), checked: false })),
        ...d.touched.lists.map((l) => ({ key: `flist:${l.id}`, label: l.name, detail: [tr("Aufgabenliste"), tr("von {owner}", { owner: l.owner.name }), touch(l.id)].join(" · "), checked: false })),
        ...d.touched.todos.map((t) => ({ key: `ftodo:${t.id}`, label: t.title, detail: [tr("Aufgabe"), tr("Liste „{name}“ von {owner}", { name: t.list.name, owner: t.list.owner.name }), touch(t.id)].join(" · "), checked: false })),
        ...d.touched.docs.map((doc) => ({ key: `fdoc:${doc.id}`, label: doc.name, detail: [tr("Dokument"), tr("von {owner}", { owner: doc.owner.name }), touch(doc.id)].join(" · "), checked: false })),
      ],
    },
    {
      id: "vermerke",
      title: tr("Vermerke „Protokoll erledigt von …“"),
      note: tr("Angehakt = Vermerk wird entfernt (das Meeting gilt dann wieder als offen)."),
      items: d.minutes.map((m) => ({
        key: `minutes:${m.eventId}|${m.occurrence.toISOString()}`,
        label: m.event.title,
        detail: `${m.doneBy} · ${fmt(m.occurrence, "d.M.yyyy HH:mm")}`,
        checked: true,
      })),
    },
    {
      id: "protokoll",
      title: tr("Aktivitätsprotokoll"),
      note: tr("Dort bleiben Titel auch gelöschter Einträge stehen. Angehakt = Eintrag wird gelöscht."),
      items: [
        ...d.purgeUsers.map((u) => ({
          key: `loggroup:${u.id}`,
          label: tr("Alle Einträge von {name}", { name: u.name }),
          detail: [
            tr("{n} Einträge (Anmeldungen, angelegt, geändert, gelöscht …)", { n: u.counts.ownLogs }),
            [...new Set((d.ownLogsByUser.get(u.id) ?? []).filter((l) => l.area !== "konto").map((l) => l.title))].slice(0, 12).join(", "),
          ]
            .filter(Boolean)
            .join(" · "),
          checked: true,
        })),
        ...d.otherLogs.map((l) => ({
          key: `log:${l.id}`,
          label: l.title,
          detail: [l.actorName, tr(ACTIONS[l.action as Action] ?? l.action), fmt(l.createdAt, "d.M.yyyy HH:mm")].join(" · "),
          checked: true,
        })),
      ],
    },
  ];
  return sections;
}

/** Sicherung als JSON (inkl. Dateiinhalte als Base64), bevor gelöscht wird. */
export async function backupPurge(d: PurgeData) {
  const uid = d.users.map((u) => u.id);
  const docIds = d.docs.map((x) => x.id);
  const [events, contacts, lists, foreignTodos, documents, folders, trash, apiKeys, shares, minutes, logs] = await Promise.all([
    db.event.findMany({ where: { ownerId: { in: uid } }, include: { shares: true, minutes: true, contacts: { select: { id: true } }, documents: { select: { id: true } } } }),
    db.contact.findMany({ where: { ownerId: { in: uid } }, include: { shares: true } }),
    db.todoList.findMany({ where: { ownerId: { in: uid } }, include: { shares: true, todos: { include: { assignees: true, documents: { select: { id: true } } } } } }),
    db.todo.findMany({ where: { id: { in: d.foreignTodos.map((t) => t.id) } }, include: { assignees: true } }),
    db.document.findMany({ where: { id: { in: docIds } }, include: { shares: true } }),
    db.folder.findMany({ where: { ownerId: { in: uid } } }),
    db.todoListTrash.findMany({ where: { ownerId: { in: uid } } }),
    db.apiKey.findMany({ where: { userId: { in: uid } }, omit: { hash: true } }),
    Promise.all([
      db.eventShare.findMany({ where: { userId: { in: uid } } }),
      db.contactShare.findMany({ where: { userId: { in: uid } } }),
      db.todoListShare.findMany({ where: { userId: { in: uid } } }),
      db.documentShare.findMany({ where: { userId: { in: uid } } }),
      db.todoAssignee.findMany({ where: { userId: { in: uid } } }),
    ]),
    d.minutes,
    db.activityLog.findMany({
      where: { id: { in: [...[...d.ownLogsByUser.values()].flat().map((l) => l.id), ...d.otherLogs.map((l) => l.id)] } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const files: Record<string, string> = {};
  for (const doc of d.docs) {
    const bytes = await storage.get(doc.storageKey, doc.id).catch(() => null);
    if (bytes) files[doc.id] = Buffer.from(bytes).toString("base64");
  }
  return {
    erstellt: new Date().toISOString(),
    hinweis: "Sicherung vor „Nutzer samt Daten und Spuren entfernen“. Dateiinhalte unter files (Base64, Schlüssel = Dokument-ID).",
    users: d.users,
    events,
    contacts,
    lists,
    todosInOtherLists: foreignTodos,
    documents,
    files,
    folders,
    trash,
    apiKeys,
    shares: { events: shares[0], contacts: shares[1], lists: shares[2], documents: shares[3], assignments: shares[4] },
    touchedByThem: d.touched,
    minutes,
    activityLog: logs,
  };
}

/** Führt das Löschen aus. Nur Schlüssel aus der frisch gesammelten Vorschau werden beachtet. */
export async function executePurge(d: PurgeData, adminId: string, selected: Set<string>, deleteAccounts: Set<string>) {
  const pick = (prefix: string, ids: string[]) => ids.filter((id) => selected.has(`${prefix}:${id}`));
  const uid = d.users.map((u) => u.id);
  const accountIds = uid.filter((id) => deleteAccounts.has(id));

  const del = {
    events: pick("event", d.events.map((x) => x.id)),
    contacts: pick("contact", d.contacts.map((x) => x.id)),
    lists: pick("list", d.lists.map((x) => x.id)),
    todos: pick("todo", d.foreignTodos.map((x) => x.id)),
    docs: pick("doc", d.docs.map((x) => x.id)),
    trash: [...pick("trash", d.trash.map((x) => x.id)), ...d.trash.filter((t) => deleteAccounts.has(t.ownerId)).map((t) => t.id)],
    fevents: pick("fevent", d.touched.events.map((x) => x.id)),
    fcontacts: pick("fcontact", d.touched.contacts.map((x) => x.id)),
    flists: pick("flist", d.touched.lists.map((x) => x.id)),
    ftodos: pick("ftodo", d.touched.todos.map((x) => x.id)),
    fdocs: pick("fdoc", d.touched.docs.map((x) => x.id)),
  };
  const minutes = d.minutes.filter((m) => selected.has(`minutes:${m.eventId}|${m.occurrence.toISOString()}`));
  const logIds = [
    ...d.otherLogs.filter((l) => selected.has(`log:${l.id}`)).map((l) => l.id),
    ...[...d.ownLogsByUser.entries()].filter(([id]) => selected.has(`loggroup:${id}`)).flatMap(([, logs]) => logs.map((l) => l.id)),
  ];
  const docIds = [...del.docs, ...del.fdocs];
  const storageKeys = (await db.document.findMany({ where: { id: { in: docIds } }, select: { storageKey: true } })).map((x) => x.storageKey);
  storageKeys.push(...(await versionKeys(docIds)));

  await db.$transaction(async (tx) => {
    await tx.event.deleteMany({ where: { id: { in: [...del.events, ...del.fevents] } } });
    await tx.contact.deleteMany({ where: { id: { in: [...del.contacts, ...del.fcontacts] } } });
    await tx.todo.deleteMany({ where: { id: { in: [...del.todos, ...del.ftodos] } } });
    await tx.todoList.deleteMany({ where: { id: { in: [...del.lists, ...del.flists] } } });
    await tx.document.deleteMany({ where: { id: { in: docIds } } });
    await tx.todoListTrash.deleteMany({ where: { id: { in: del.trash } } });
    for (const m of minutes)
      await tx.eventMinutes.delete({ where: { eventId_occurrence: { eventId: m.eventId, occurrence: m.occurrence } } });
    await tx.activityLog.deleteMany({ where: { id: { in: logIds } } });

    if (accountIds.length) {
      // Was bleiben soll, geht an den Admin über, damit es nicht per Kaskade mitgelöscht wird
      const owner = { ownerId: { in: accountIds } };
      await tx.event.updateMany({ where: owner, data: { ownerId: adminId } });
      await tx.contact.updateMany({ where: owner, data: { ownerId: adminId } });
      await tx.todoList.updateMany({ where: owner, data: { ownerId: adminId } });
      await tx.document.updateMany({ where: owner, data: { ownerId: adminId, folderId: null } });
      await tx.todo.updateMany({ where: { createdById: { in: accountIds } }, data: { createdById: adminId } });
      // Favoriten anderer auf diese Konten entfernen
      for (const id of accountIds)
        await tx.$executeRaw`UPDATE "user" SET "favoriteTeam" = array_remove("favoriteTeam", ${id}) WHERE ${id} = ANY("favoriteTeam")`;
      // Rest (Sitzungen, Konten, Freigaben, Zuweisungen, API-Schlüssel, Push, Ordner, Filter, Auswertungen) per Kaskade
      await tx.user.deleteMany({ where: { id: { in: accountIds } } });
    }
  }, { timeout: 60_000 });

  for (const key of storageKeys) await storage.remove(key).catch(() => undefined);

  return {
    accounts: accountIds.length,
    entries: Object.values(del).reduce((s, a) => s + a.length, 0) + minutes.length,
    logs: logIds.length,
  };
}
