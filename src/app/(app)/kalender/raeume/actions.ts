"use server";

import { getT } from "@/server/i18n";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import type { FormState } from "@/app/(auth)/actions";
import { logActivity } from "@/server/activity";

const roomSchema = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen eingeben.").max(100),
  capacity: z
    .string()
    .optional()
    .transform((v) => (v ? Math.max(1, Math.min(10000, Math.round(Number(v)) || 1)) : null)),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
});

/** Raum anlegen (nur Admins). */
export async function createRoom(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requireAdmin();
  const parsed = roomSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  if (await db.room.findUnique({ where: { name: parsed.data.name } }))
    return { error: tr("Einen Raum mit diesem Namen gibt es schon.") };
  const room = await db.room.create({ data: parsed.data });
  await logActivity({ actor: user, action: "angelegt", area: "kalender", title: `Raum „${room.name}“`, targetId: null });
  revalidatePath("/kalender/raeume");
  return { message: tr("Raum „{name}“ angelegt.", { name: room.name }) };
}

/** Raum löschen (nur Admins). Termine behalten ihre Daten, nur der Raum fällt weg. */
export async function deleteRoom(id: string) {
  const user = await requireAdmin();
  const room = await db.room.delete({ where: { id } }).catch(() => null);
  if (room)
    await logActivity({ actor: user, action: "geloescht", area: "kalender", title: `Raum „${room.name}“`, targetId: null });
  revalidatePath("/kalender/raeume");
}
