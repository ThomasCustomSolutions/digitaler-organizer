"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { canDelete, canEdit } from "@/server/access";
import { MAX_FILE_BYTES, storage } from "@/server/storage";
import type { FormState } from "@/app/(auth)/actions";
import { logActivity } from "@/server/activity";

/** "Steuern / 2026/" -> "Steuern/2026" */
function normalizeFolder(v: unknown) {
  return String(v ?? "")
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean)
    .join("/")
    .slice(0, 200);
}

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

export async function uploadDocuments(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("dokumente.anlegen");
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { error: "Bitte mindestens eine Datei auswählen." };
  const tooBig = files.find((f) => f.size > MAX_FILE_BYTES);
  if (tooBig) return { error: `„${tooBig.name}“ ist größer als 20 MB.` };

  const folder = normalizeFolder(formData.get("folder"));
  const tags = parseTags(formData.get("tags"));

  for (const file of files) {
    const storageKey = `${user.id}/${randomUUID()}`;
    const mimeType = file.type || "application/octet-stream";
    const doc = await db.document.create({
      data: { name: file.name.slice(0, 255), folder, tags, mimeType, size: file.size, storageKey, ownerId: user.id },
    });
    try {
      await storage.put(storageKey, doc.id, Buffer.from(await file.arrayBuffer()), mimeType);
    } catch (e) {
      await db.document.delete({ where: { id: doc.id } });
      throw e;
    }
    await logActivity({ actor: user, action: "hochgeladen", area: "dokumente", title: doc.name, targetId: doc.id });
  }
  revalidatePath("/dokumente");
  redirect(`/dokumente${folder ? `?ordner=${encodeURIComponent(folder)}` : ""}`);
}

const metaSchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(255),
  description: z.string().trim().max(2000).optional(),
});

export async function updateDocument(id: string, _: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("dokumente.anlegen");
  const parsed = metaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const res = await db.document.updateMany({
    where: { id, ...canEdit(user, "dokumente") },
    data: {
      name: parsed.data.name,
      description: parsed.data.description || null,
      folder: normalizeFolder(formData.get("folder")),
      tags: parseTags(formData.get("tags")),
    },
  });
  if (res.count === 0) return { error: "Keine Berechtigung." };
  await logActivity({ actor: user, action: "geaendert", area: "dokumente", title: parsed.data.name, targetId: id });
  revalidatePath("/dokumente");
  return { message: "Gespeichert." };
}

export async function deleteDocument(id: string) {
  const user = await requirePermission("dokumente.anlegen");
  const doc = await db.document.findFirst({ where: { id, ...canDelete(user, "dokumente") } });
  if (doc) {
    await storage.remove(doc.storageKey);
    await db.document.delete({ where: { id } });
    await logActivity({ actor: user, action: "geloescht", area: "dokumente", title: doc.name, targetId: id });
  }
  revalidatePath("/dokumente");
  redirect("/dokumente");
}
