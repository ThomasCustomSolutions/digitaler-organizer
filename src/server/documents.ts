import "server-only";
import { existingFolderName } from "@/server/duplicates";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { canDelete, canEdit, canShare } from "@/server/access";
import { storage } from "@/server/storage";
import { allowedMimeType } from "@/lib/file-types";
import { logActivity } from "@/server/activity";

/** "Steuern / 2026" -> "Steuern 2026": Ordner haben nur noch eine Ebene. */
export function normalizeFolder(v: unknown) {
  return String(v ?? "")
    .replace(/[/\\]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/** Speichert eine (vorher geprüfte) Datei als Dokument des Nutzers. */
export async function saveUpload(
  user: Actor,
  file: File,
  opts: { folder?: string; tags?: string[]; isTemplate?: boolean } = {},
) {
  const mimeType = allowedMimeType(file.name);
  if (!mimeType) throw new Error("Dateityp nicht erlaubt");
  const storageKey = `${user.id}/${randomUUID()}`;
  const doc = await db.document.create({
    data: {
      name: file.name.slice(0, 255),
      // „steuern“ landet im vorhandenen Ordner „Steuern“ statt in einem zweiten
      folder: await existingFolderName(user.id, opts.folder ?? ""),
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
