"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { canShare } from "@/server/access";
import type { Module } from "@/lib/permissions";

const shareSchema = z.object({
  type: z.enum(["event", "contact", "todoList", "document"]),
  id: z.string().min(1),
  entries: z.array(z.object({ userId: z.string(), level: z.enum(["none", "read", "edit"]) })),
  path: z.string().startsWith("/"),
});

export type ShareInput = z.infer<typeof shareSchema>;

/** Setzt die Freigaben eines Eintrags neu. Nur der Eigentümer darf das. */
export async function saveShares(input: ShareInput): Promise<{ error?: string }> {
  const user = await requirePermission("teilen");
  const { type, id, entries, path } = shareSchema.parse(input);

  const ownerId = await findOwner(type, id);
  if (!ownerId || !canShare({ ownerId }, user, moduleOf[type]))
    return { error: "Keine Berechtigung, die Freigaben zu ändern." };

  const active = entries.filter((e) => e.level !== "none" && e.userId !== ownerId);
  const rows = active.map((e) => ({ userId: e.userId, canEdit: e.level === "edit" }));

  await db.$transaction(async (tx) => {
    switch (type) {
      case "event":
        await tx.eventShare.deleteMany({ where: { eventId: id } });
        await tx.eventShare.createMany({ data: rows.map((r) => ({ ...r, eventId: id })) });
        break;
      case "contact":
        await tx.contactShare.deleteMany({ where: { contactId: id } });
        await tx.contactShare.createMany({ data: rows.map((r) => ({ ...r, contactId: id })) });
        break;
      case "todoList":
        await tx.todoListShare.deleteMany({ where: { listId: id } });
        await tx.todoListShare.createMany({ data: rows.map((r) => ({ ...r, listId: id })) });
        break;
      case "document":
        await tx.documentShare.deleteMany({ where: { documentId: id } });
        await tx.documentShare.createMany({ data: rows.map((r) => ({ ...r, documentId: id })) });
        break;
    }
  });

  revalidatePath(path);
  return {};
}

const moduleOf: Record<ShareInput["type"], Module> = {
  event: "kalender",
  contact: "kontakte",
  todoList: "aufgaben",
  document: "dokumente",
};

async function findOwner(type: ShareInput["type"], id: string) {
  const select = { ownerId: true } as const;
  const row =
    type === "event"
      ? await db.event.findUnique({ where: { id }, select })
      : type === "contact"
        ? await db.contact.findUnique({ where: { id }, select })
        : type === "todoList"
          ? await db.todoList.findUnique({ where: { id }, select })
          : await db.document.findUnique({ where: { id }, select });
  return row?.ownerId;
}
