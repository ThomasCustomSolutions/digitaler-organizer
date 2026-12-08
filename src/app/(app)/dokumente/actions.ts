"use server";

import { getT } from "@/server/i18n";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { parseTags } from "@/server/validation";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/session";
import { canSeeDocument } from "@/server/access";
import { storage } from "@/server/storage";
import type { FormState } from "@/app/(auth)/actions";
import { logActivity } from "@/server/activity";
import { deleteWhere, editWhere, restoreVersion, saveUpload, uploadNewVersion, versionKeys } from "@/server/documents";
import { checkFiles } from "@/lib/file-types";
import { documentOptions } from "@/server/event-links";
import { cleanFolderName, folderChoices, folderFromForm, folderTree, ownFolderId, siblingNamed, subtreeIds } from "@/server/folders";
import type { LinkOption } from "@/components/link-picker";


const filesOf = (formData: FormData) =>
  formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);


export async function uploadDocuments(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const files = filesOf(formData);
  if (files.length === 0) return { error: tr("Bitte mindestens eine Datei auswählen.") };
  const err = checkFiles(files, tr);
  if (err) return { error: err };

  const isTemplate = formData.get("vorlage") === "1";
  if (isTemplate && !can(user, "vorlagen")) return { error: tr("Keine Berechtigung für Vorlagen.") };
  // Ablage: „Meine Dokumente“ (privat, Standard) oder „Für alle“
  const forAll = !isTemplate && formData.get("ablage") === "alle";
  const folderId = isTemplate || forAll ? null : await folderFromForm(user.id, formData);
  const tags = parseTags(formData.get("tags"));

  for (const file of files) await saveUpload(user, file, { folderId, tags, isTemplate, forAll });
  revalidatePath("/dokumente");
  redirect(isTemplate ? "/dokumente?vorlagen" : forAll ? "/dokumente?ordner=fueralle" : `/dokumente?ordner=${folderId ?? "ablage"}`);
}

/** Hochladen direkt aus einem Termin oder einer Aufgabe. Gibt die neue Auswahl-Option zurück. */
export async function uploadAttachment(formData: FormData): Promise<{ error: string } | { options: LinkOption[] }> {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const files = filesOf(formData);
  if (files.length === 0) return { error: tr("Bitte eine Datei auswählen.") };
  const err = checkFiles(files, tr);
  if (err) return { error: err };
  const folderId = await folderFromForm(user.id, formData);
  const docs = [];
  for (const file of files) docs.push(await saveUpload(user, file, { folderId }));
  revalidatePath("/dokumente");
  return { options: await documentOptions(docs, user.id) };
}

const metaSchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(255),
  description: z.string().trim().max(2000).optional(),
});

export async function updateDocument(id: string, _: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("dokumente.sehen");
  const parsed = metaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const docOwner = await db.document.findUnique({ where: { id }, select: { ownerId: true, isTemplate: true } });
  // Ordner und Ablage nur für eigene Dateien (der Baum gehört dem Besitzer)
  const own = docOwner?.ownerId === user.id && !docOwner.isTemplate;
  const forAll = own && formData.has("ablage") ? formData.get("ablage") === "alle" : null;
  const moveFolder = own && formData.has("folderId") && !forAll;
  const res = await db.document.updateMany({
    where: { AND: [{ id }, editWhere(user)] },
    data: {
      name: parsed.data.name,
      description: parsed.data.description || null,
      ...(moveFolder && { folderId: await folderFromForm(user.id, formData) }),
      ...(forAll !== null && { forAll, ...(forAll && { folderId: null }) }),
      tags: parseTags(formData.get("tags")),
    },
  });
  if (res.count === 0) return { error: tr("Keine Berechtigung.") };
  await logActivity({ actor: user, action: "geaendert", area: "dokumente", title: parsed.data.name, targetId: id });
  revalidatePath("/dokumente");
  return { message: tr("Gespeichert.") };
}

/** Eigene Dokumente in einen eigenen Ordner legen (Ziehen oder Mehrfachauswahl). folderId null = oberste Ebene. */
export async function moveDocuments(ids: string[], folderId: string | null): Promise<{ error?: string; moved?: number }> {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const target = folderId ? await ownFolderId(user.id, folderId) : null;
  if (folderId && !target) return { error: tr("Ordner nicht gefunden.") };
  const res = await db.document.updateMany({
    where: { id: { in: ids.slice(0, 500) }, isTemplate: false, ownerId: user.id },
    // In einen eigenen Ordner gezogen = wieder „Meine Dokumente“ (privat)
    data: { folderId: target, forAll: false },
  });
  if (res.count === 0) return { error: tr("Nur eigene Dateien können in deine Ordner verschoben werden.") };
  revalidatePath("/dokumente");
  return { moved: res.count };
}

/** Neuer Ordner (optional als Unterordner). Gleicher Name auf derselben Ebene ist nicht erlaubt. */
export async function createFolder(parentId: string | null, name: string): Promise<{ error?: string; id?: string }> {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const clean = cleanFolderName(name);
  if (!clean) return { error: tr("Bitte einen Namen eingeben.") };
  const parent = parentId ? await ownFolderId(user.id, parentId) : null;
  if (parentId && !parent) return { error: tr("Ordner nicht gefunden.") };
  if (await siblingNamed(user.id, parent, clean)) return { error: tr("Hier gibt es schon einen Ordner „{name}“.", { name: clean }) };
  const f = await db.folder.create({ data: { name: clean, parentId: parent, ownerId: user.id } });
  await logActivity({ actor: user, action: "angelegt", area: "dokumente", title: tr("Ordner {name}", { name: clean }), targetId: f.id });
  revalidatePath("/dokumente");
  return { id: f.id };
}

/** Ordner umbenennen und/oder in einen anderen Ordner verschieben (nicht in sich selbst). */
export async function updateFolder(id: string, name: string, parentId: string | null): Promise<{ error?: string }> {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const clean = cleanFolderName(name);
  if (!clean) return { error: tr("Bitte einen Namen eingeben.") };
  const { byId } = await folderTree(user.id);
  const node = byId.get(id);
  if (!node) return { error: tr("Ordner nicht gefunden.") };
  const parent = parentId && byId.has(parentId) ? parentId : null;
  if (parent && subtreeIds(node).includes(parent)) return { error: tr("Ein Ordner kann nicht in sich selbst verschoben werden.") };
  if (await siblingNamed(user.id, parent, clean, id)) return { error: tr("Hier gibt es schon einen Ordner „{name}“.", { name: clean }) };
  await db.folder.update({ where: { id }, data: { name: clean, parentId: parent } });
  revalidatePath("/dokumente");
  return {};
}

/**
 * Ordner löschen: Dateien und Unterordner wandern eine Ebene nach oben, es geht
 * nichts verloren. Gleichnamige Unterordner werden dabei zusammengeführt.
 */
export async function deleteFolder(id: string): Promise<{ error?: string; parentId?: string | null }> {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const f = await db.folder.findFirst({ where: { id, ownerId: user.id } });
  if (!f) return { error: tr("Ordner nicht gefunden.") };
  await db.$transaction(async (tx) => {
    await tx.document.updateMany({ where: { folderId: id }, data: { folderId: f.parentId } });
    const children = await tx.folder.findMany({ where: { parentId: id } });
    for (const c of children) {
      const twin = (await tx.folder.findMany({ where: { ownerId: user.id, parentId: f.parentId, id: { not: id } } })).find(
        (x) => x.name.toLocaleLowerCase("de") === c.name.toLocaleLowerCase("de"),
      );
      if (!twin) await tx.folder.update({ where: { id: c.id }, data: { parentId: f.parentId } });
      else {
        // Inhalt in den vorhandenen Ordner gleichen Namens
        await tx.document.updateMany({ where: { folderId: c.id }, data: { folderId: twin.id } });
        await tx.folder.updateMany({ where: { parentId: c.id }, data: { parentId: twin.id } });
        await tx.folder.delete({ where: { id: c.id } });
      }
    }
    await tx.folder.delete({ where: { id } });
  });
  await logActivity({ actor: user, action: "geloescht", area: "dokumente", title: tr("Ordner {name}", { name: f.name }), targetId: id });
  revalidatePath("/dokumente");
  return { parentId: f.parentId };
}

/** Ordner des Nutzers für Auswahlfelder (z. B. im Popup „Datei hochladen“ am Termin). */
export async function myFolders() {
  const user = await requirePermission("dokumente.sehen");
  return folderChoices(user.id);
}

const MAX_TEXT = 500_000;

/** Text-Dokument (txt, md, csv) direkt in der App bearbeiten, z. B. ein Protokoll. */
export async function saveDocumentText(id: string, _: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const text = String(formData.get("content") ?? "").replace(/\r\n/g, "\n");
  if (text.length > MAX_TEXT) return { error: tr("Der Text ist zu lang.") };
  const d = await db.document.findFirst({ where: { AND: [{ id }, editWhere(user)] } });
  if (!d || !/^text\/(plain|markdown|csv)$/.test(d.mimeType)) return { error: tr("Keine Berechtigung.") };
  const data = Buffer.from(text, "utf8");
  await storage.put(d.storageKey, d.id, data, d.mimeType);
  await db.document.update({ where: { id }, data: { size: data.length } });
  await logActivity({ actor: user, action: "geaendert", area: "dokumente", title: d.name, targetId: id });
  revalidatePath(`/dokumente/${id}`);
  return { message: tr("Gespeichert.") };
}

/** „Neue Version hochladen“: ersetzt die Datei, die bisherige Fassung bleibt im Verlauf. */
export async function uploadVersion(id: string, formData: FormData): Promise<{ error?: string; message?: string }> {
  const tr = await getT();
  const user = await requirePermission("dokumente.sehen");
  const file = filesOf(formData)[0];
  if (!file) return { error: tr("Bitte eine Datei auswählen.") };
  const err = checkFiles([file], tr);
  if (err) return { error: err };
  const res = await uploadNewVersion(user, id, { name: file.name, data: Buffer.from(await file.arrayBuffer()) });
  if (!res.ok) return { error: res.reason === "type" ? tr("Dateityp nicht erlaubt.") : tr("Keine Berechtigung.") };
  revalidatePath("/dokumente");
  revalidatePath(`/dokumente/${id}`);
  return { message: tr("Version {n} gespeichert.", { n: res.version }) };
}

/** Ältere Fassung wiederherstellen (wird zur neuen aktuellen Version). */
export async function restoreDocumentVersion(id: string, versionId: string): Promise<{ error?: string; message?: string }> {
  const tr = await getT();
  const user = await requirePermission("dokumente.sehen");
  const res = await restoreVersion(user, id, versionId);
  if (!res.ok) return { error: res.reason === "missing" ? tr("Diese Version gibt es nicht mehr.") : tr("Keine Berechtigung.") };
  revalidatePath("/dokumente");
  revalidatePath(`/dokumente/${id}`);
  return { message: tr("Wiederhergestellt als Version {n}.", { n: res.version }) };
}

/** Vorlage als eigene Kopie in „Meine Dokumente“ ablegen. */
export async function copyTemplate(id: string) {
  const user = await requirePermission("dokumente.anlegen");
  const t = await db.document.findFirst({ where: { AND: [{ id }, canSeeDocument(user)] } });
  if (!t) redirect("/dokumente");
  const data = await storage.get(t.storageKey, t.id);
  if (!data) redirect(`/dokumente/${id}`);
  const storageKey = `${user.id}/${randomUUID()}`;
  const copy = await db.document.create({
    data: {
      name: t.name,
      description: t.description,
      tags: t.tags,
      mimeType: t.mimeType,
      size: t.size,
      storageKey,
      ownerId: user.id,
    },
  });
  await storage.put(storageKey, copy.id, Buffer.from(data), t.mimeType);
  await logActivity({ actor: user, action: "angelegt", area: "dokumente", title: `${t.name} (Kopie)`, targetId: copy.id });
  revalidatePath("/dokumente");
  redirect(`/dokumente/${copy.id}`);
}

export async function deleteDocument(id: string) {
  const user = await requirePermission("dokumente.sehen");
  const doc = await db.document.findFirst({ where: { AND: [{ id }, deleteWhere(user)] } });
  if (doc) {
    const keys = await versionKeys([id]);
    await storage.remove(doc.storageKey);
    await db.document.delete({ where: { id } });
    for (const k of keys) await storage.remove(k).catch(() => undefined);
    await logActivity({ actor: user, action: "geloescht", area: "dokumente", title: doc.name, targetId: id });
  }
  revalidatePath("/dokumente");
  redirect(doc?.isTemplate ? "/dokumente?vorlagen" : doc?.forAll ? "/dokumente?ordner=fueralle" : `/dokumente?ordner=${doc?.folderId ?? "ablage"}`);
}
