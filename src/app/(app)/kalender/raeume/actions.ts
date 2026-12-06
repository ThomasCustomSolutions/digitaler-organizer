"use server";

import { getT } from "@/server/i18n";
import { revalidatePath } from "next/cache";
import { roomSchema } from "@/server/validation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import type { FormState } from "@/app/(auth)/actions";
import { logActivity } from "@/server/activity";
import { findRoomDuplicate } from "@/server/duplicates";


/** Raum anlegen (nur Admins). */
export async function createRoom(_: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requireAdmin();
  const parsed = roomSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  if (await findRoomDuplicate(parsed.data.name))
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
