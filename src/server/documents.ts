import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { canDelete, canEdit, canShare } from "@/server/access";
import { storage } from "@/server/storage";
import { allowedMimeType, extensionOf } from "@/lib/file-types";
import { logActivity } from "@/server/activity";

/** Speichert eine (vorher geprüfte) Datei als Dokument des Nutzers. */
export async function saveUpload(
  user: Actor,
  file: File,
  opts: { folderId?: string | null; tags?: string[]; isTemplate?: boolean; forAll?: boolean; mimeType?: string } = {},
) {
  const mimeType = opts.mimeType ?? allowedMimeType(file.name);
  if (!mimeType) throw new Error("Dateityp nicht erlaubt");
  const storageKey = `${user.id}/${randomUUID()}`;
  const doc = await db.document.create({
    data: {
      name: file.name.slice(0, 255),
      // Ordner gehören immer dem Besitzer der Datei; Vorlagen und „Für alle“ liegen in keinem Ordner
      folderId: opts.isTemplate || opts.forAll ? null : (opts.folderId ?? null),
      forAll: !opts.isTemplate && !!opts.forAll,
      tags: opts.tags ?? [],
      isTemplate: opts.isTemplate ?? false,
      mimeType,
      size: file.size,
      storageKey,
      ownerId: user.id,
    },
  });
  try {
    await storage.put(storageKey, doc.id, Buffer.from(await file.arrayBuffer()), mimeType);
  } catch (e) {
    await db.document.delete({ where: { id: doc.id } });
    throw e;
  }
  await logActivity({ actor: user, action: "hochgeladen", area: "dokumente", title: doc.name, targetId: doc.id });
  return doc;
}

/**
 * Rechte-Regel für Anhänge: Wer einen Termin oder eine Aufgabe mit Anhang speichert oder teilt,
 * gibt den Teilnehmern (Termin: Freigaben, Aufgabe: Mitglieder der Liste) automatisch
 * Leserecht auf die Anhänge – aber nur für Dateien, die er selbst freigeben darf
 * (eigene Dateien mit Recht "teilen"). Bestehende Rechte werden nie verringert.
 * Vorlagen sind ohnehin für alle lesbar. Alle anderen sehen den Anhang als „gesperrt“.
 */
export async function grantAttachmentAccess(user: Actor, documentIds: string[], userIds: string[]) {
  if (documentIds.length === 0 || userIds.length === 0) return;
  const docs = await db.document.findMany({
    where: { id: { in: documentIds }, isTemplate: false },
    select: { id: true, ownerId: true },
  });
  const rows = docs
    .filter((d) => canShare(d, user, "dokumente"))
    .flatMap((d) => userIds.filter((u) => u !== d.ownerId).map((userId) => ({ documentId: d.id, userId, canEdit: false })));
  if (rows.length) await db.documentShare.createMany({ data: rows, skipDuplicates: true });
}

/** Teilnehmer eines Termins: Besitzer und alle Freigaben. */
export async function eventParticipants(eventId: string) {
  const e = await db.event.findUnique({ where: { id: eventId }, select: { ownerId: true, shares: { select: { userId: true } } } });
  return e ? [e.ownerId, ...e.shares.map((s) => s.userId)] : [];
}

/** Mitglieder einer Aufgabenliste: Besitzer und alle Freigaben. */
export async function listMembers(listId: string) {
  const l = await db.todoList.findUnique({ where: { id: listId }, select: { ownerId: true, shares: { select: { userId: true } } } });
  return l ? [l.ownerId, ...l.shares.map((s) => s.userId)] : [];
}

/** Wer darf dieses Dokument bearbeiten? Vorlagen: nur mit Recht "vorlagen". */
export const editWhere = (user: Actor) => ({
  OR: [{ AND: [{ isTemplate: false }, canEdit(user, "dokumente")] }, ...(can(user, "vorlagen") ? [{ isTemplate: true }] : [])],
});
export const deleteWhere = (user: Actor) => ({
  OR: [{ AND: [{ isTemplate: false }, canDelete(user, "dokumente")] }, ...(can(user, "vorlagen") ? [{ isTemplate: true }] : [])],
});

// --- Versionen ---------------------------------------------------------------------------------

/** So viele ältere Fassungen bleiben je Dokument erhalten (Render-Datenbank ist klein). */
export const MAX_VERSIONS = 10;

/** Felder einer älteren Fassung ohne Inhalt (data nie mitladen). */
export const versionSelect = {
  id: true,
  version: true,
  name: true,
  mimeType: true,
  size: true,
  uploadedAt: true,
  uploadedBy: true,
  createdAt: true,
} as const;

export function listVersions(documentId: string) {
  return db.documentVersion.findMany({ where: { documentId }, select: versionSelect, orderBy: { version: "desc" } });
}

/** Name bleibt, nur eine andere Dateiendung wird übernommen (bericht.docx → bericht.pdf). */
export function nameForVersion(current: string, fileName: string) {
  const ext = extensionOf(fileName);
  const old = extensionOf(current);
  if (!ext || ext === old) return current;
  const base = old ? current.slice(0, -(old.length + 1)) : current;
  return `${base}.${ext}`.slice(0, 255);
}

type DocForVersion = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  storageKey: string;
  version: number;
  createdAt: Date;
  fileUpdatedAt: Date | null;
  fileUpdatedBy: string | null;
  owner: { name: string };
};

/** Legt die aktuelle Fassung als ältere Version ab und entfernt alles über MAX_VERSIONS. */
async function archiveCurrent(doc: DocForVersion) {
  const data = await storage.get(doc.storageKey, doc.id);
  if (data) {
    const v = await db.documentVersion.create({
      data: {
        documentId: doc.id,
        version: doc.version,
        name: doc.name,
        mimeType: doc.mimeType,
        size: data.byteLength,
        storageKey: `${doc.storageKey}.v${doc.version}.${randomUUID().slice(0, 8)}`,
        uploadedAt: doc.fileUpdatedAt ?? doc.createdAt,
        uploadedBy: doc.fileUpdatedBy ?? doc.owner.name,
      },
      select: { id: true, storageKey: true },
    });
    await storage.putVersion(v.storageKey, v.id, data, doc.mimeType);
  }
  const old = await db.documentVersion.findMany({
    where: { documentId: doc.id },
    select: { id: true, storageKey: true },
    orderBy: { version: "desc" },
    skip: MAX_VERSIONS,
  });
  if (old.length) {
    await db.documentVersion.deleteMany({ where: { id: { in: old.map((v) => v.id) } } });
    for (const v of old) await storage.remove(v.storageKey).catch(() => undefined);
  }
}

const docForVersion = { owner: { select: { name: true } } } as const;

export type VersionResult = { ok: true; name: string; version: number } | { ok: false; reason: "forbidden" | "type" | "missing" };

/**
 * „Neue Version hochladen“: ersetzt den Inhalt, Name (bis auf die Endung), Ordner, Freigaben und
 * Verknüpfungen bleiben. Darf, wer das Dokument bearbeiten darf (editWhere). Die bisherige
 * Fassung wandert in den Verlauf.
 */
export async function uploadNewVersion(
  user: Actor,
  id: string,
  file: { name: string; data: Buffer },
  /** Anzeigename für „hochgeladen von“ (API: ohne Schlüsselname) */
  byName = user.name,
): Promise<VersionResult> {
  const mimeType = allowedMimeType(file.name);
  if (!mimeType) return { ok: false, reason: "type" };
  const doc = await db.document.findFirst({ where: { AND: [{ id }, editWhere(user)] }, include: docForVersion });
  if (!doc) return { ok: false, reason: "forbidden" };
  await archiveCurrent(doc);
  const name = nameForVersion(doc.name, file.name);
  await storage.put(doc.storageKey, doc.id, file.data, mimeType);
  const version = doc.version + 1;
  await db.document.update({
    where: { id },
    data: { name, mimeType, size: file.data.byteLength, version, fileUpdatedAt: new Date(), fileUpdatedBy: byName },
  });
  await logActivity({ actor: user, action: "neue_version", area: "dokumente", title: `${name} (Version ${version})`, targetId: id });
  return { ok: true, name, version };
}

/** Ältere Fassung wiederherstellen: wird als neue, aktuelle Version gespeichert, nichts geht verloren. */
export async function restoreVersion(user: Actor, id: string, versionId: string, byName = user.name): Promise<VersionResult> {
  const doc = await db.document.findFirst({ where: { AND: [{ id }, editWhere(user)] }, include: docForVersion });
  if (!doc) return { ok: false, reason: "forbidden" };
  const v = await db.documentVersion.findFirst({ where: { id: versionId, documentId: id }, select: { ...versionSelect, storageKey: true } });
  const data = v && (await storage.getVersion(v.storageKey, v.id));
  if (!v || !data) return { ok: false, reason: "missing" };
  await archiveCurrent(doc);
  const name = nameForVersion(doc.name, v.name);
  await storage.put(doc.storageKey, doc.id, Buffer.from(data), v.mimeType);
  const version = doc.version + 1;
  await db.document.update({
    where: { id },
    data: { name, mimeType: v.mimeType, size: data.byteLength, version, fileUpdatedAt: new Date(), fileUpdatedBy: byName },
  });
  await logActivity({
    actor: user,
    action: "version_wiederhergestellt",
    area: "dokumente",
    title: `${name} (Version ${v.version} → ${version})`,
    targetId: id,
  });
  return { ok: true, name, version };
}

/** Speicherschlüssel aller älteren Fassungen (zum Aufräumen im S3-Speicher nach dem Löschen). */
export async function versionKeys(documentIds: string[]) {
  if (documentIds.length === 0) return [];
  return (await db.documentVersion.findMany({ where: { documentId: { in: documentIds } }, select: { storageKey: true } })).map((v) => v.storageKey);
}
