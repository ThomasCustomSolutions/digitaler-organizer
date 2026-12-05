"use server";

import { getT } from "@/server/i18n";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { can, requirePermission, type Actor } from "@/lib/session";
import { canDelete, canEdit, canSeeDocument } from "@/server/access";
import { storage } from "@/server/storage";
import type { FormState } from "@/app/(auth)/actions";
import { logActivity } from "@/server/activity";
import { normalizeFolder, saveUpload } from "@/server/documents";
import { checkFiles } from "@/lib/file-types";
import { documentOption } from "@/server/event-links";
import type { LinkOption } from "@/components/link-picker";

function parseTags(v: unknown) {
  return [
    ...new Set(
      String(v ?? "")
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .map((t) => t.slice(0, 40)),
    ),
  ].slice(0, 20);
}

const filesOf = (formData: FormData) =>
  formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);

/** Wer darf dieses Dokument bearbeiten? Vorlagen: nur mit Recht "vorlagen". */
const editWhere = (user: Actor) => ({
  OR: [{ AND: [{ isTemplate: false }, canEdit(user, "dokumente")] }, ...(can(user, "vorlagen") ? [{ isTemplate: true }] : [])],
});
const deleteWhere = (user: Actor) => ({
  OR: [{ AND: [{ isTemplate: false }, canDelete(user, "dokumente")] }, ...(can(user, "vorlagen") ? [{ isTemplate: true }] : [])],
});

export async function uploadDocuments(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const files = filesOf(formData);
  if (files.length === 0) return { error: tr("Bitte mindestens eine Datei auswählen.") };
  const err = checkFiles(files, tr);
  if (err) return { error: err };

  const isTemplate = formData.get("vorlage") === "1";
  if (isTemplate && !can(user, "vorlagen")) return { error: tr("Keine Berechtigung für Vorlagen.") };
  const folder = isTemplate ? "" : normalizeFolder(formData.get("folder"));
  const tags = parseTags(formData.get("tags"));

  for (const file of files) await saveUpload(user, file, { folder, tags, isTemplate });
  revalidatePath("/dokumente");
  redirect(isTemplate ? "/dokumente?vorlagen" : `/dokumente${folder ? `?ordner=${encodeURIComponent(folder)}` : ""}`);
}

/** Hochladen direkt aus einem Termin oder einer Aufgabe. Gibt die neue Auswahl-Option zurück. */
export async function uploadAttachment(formData: FormData): Promise<{ error: string } | { options: LinkOption[] }> {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const files = filesOf(formData);
  if (files.length === 0) return { error: tr("Bitte eine Datei auswählen.") };
  const err = checkFiles(files, tr);
  if (err) return { error: err };
  const folder = normalizeFolder(formData.get("folder"));
  const options: LinkOption[] = [];
  for (const file of files) options.push(documentOption(await saveUpload(user, file, { folder })));
  revalidatePath("/dokumente");
  return { options };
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
  const res = await db.document.updateMany({
    where: { AND: [{ id }, editWhere(user)] },
    data: {
      name: parsed.data.name,
      description: parsed.data.description || null,
      ...(formData.has("folder") && { folder: normalizeFolder(formData.get("folder")) }),
      tags: parseTags(formData.get("tags")),
    },
  });
  if (res.count === 0) return { error: tr("Keine Berechtigung.") };
  await logActivity({ actor: user, action: "geaendert", area: "dokumente", title: parsed.data.name, targetId: id });
  revalidatePath("/dokumente");
  return { message: tr("Gespeichert.") };
}

/** Dokument per Ziehen in einen anderen Ordner legen. */
export async function moveDocument(id: string, folder: string): Promise<{ error?: string }> {
  const tr = await getT();
  const user = await requirePermission("dokumente.anlegen");
  const res = await db.document.updateMany({
    where: { AND: [{ id, isTemplate: false }, canEdit(user, "dokumente")] },
    data: { folder: normalizeFolder(folder) },
  });
  if (res.count === 0) return { error: tr("Keine Berechtigung, dieses Dokument zu verschieben.") };
  revalidatePath("/dokumente");
  return {};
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
    await storage.remove(doc.storageKey);
    await db.document.delete({ where: { id } });
    await logActivity({ actor: user, action: "geloescht", area: "dokumente", title: doc.name, targetId: id });
  }
  revalidatePath("/dokumente");
  redirect(doc?.isTemplate ? "/dokumente?vorlagen" : "/dokumente");
}
