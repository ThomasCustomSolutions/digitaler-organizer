"use server";

import { getT } from "@/server/i18n";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { contactSchema } from "@/server/validation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { canDelete, canEdit } from "@/server/access";
import type { FormState } from "@/app/(auth)/actions";
import { logActivity } from "@/server/activity";
import { contactLabel, findContactDuplicate } from "@/server/duplicates";
import type { Tr } from "@/lib/i18n";

/** Fehlertext, wenn der Kontakt im Adressbuch des Besitzers schon existiert (sonst null). */
async function contactDuplicateError(
  tr: Tr,
  ownerId: string,
  c: Parameters<typeof findContactDuplicate>[1],
  exceptId?: string,
) {
  const dup = await findContactDuplicate(ownerId, c, exceptId);
  if (!dup) return null;
  return {
    id: dup.contact.id,
    error:
      dup.reason === "email"
        ? tr("Die E-Mail-Adresse gehört schon zum Kontakt „{name}“.", { name: contactLabel(dup.contact) })
        : tr("Den Kontakt „{name}“ gibt es schon{company}. Ergänze lieber den vorhandenen Eintrag.", {
            name: contactLabel(dup.contact),
            company: dup.contact.company ? ` (${dup.contact.company})` : "",
          }),
  };
}



export async function createContact(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requirePermission("kontakte.anlegen");
  const tr = await getT();
  const parsed = contactSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const dup = await contactDuplicateError(tr, user.id, parsed.data);
  if (dup) return { error: dup.error };
  const contact = await db.contact.create({ data: { ...parsed.data, ownerId: user.id } });
  await logActivity({
    actor: user,
    action: "angelegt",
    area: "kontakte",
    title: `${parsed.data.firstName} ${parsed.data.lastName ?? ""}`.trim(),
    targetId: contact.id,
  });
  revalidatePath("/kontakte");
  redirect(`/kontakte/${contact.id}`);
}

export async function updateContact(id: string, _: FormState, formData: FormData): Promise<FormState> {
  const tr = await getT();
  const user = await requirePermission("kontakte.anlegen");
  const parsed = contactSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const owner = await db.contact.findFirst({ where: { id, ...canEdit(user, "kontakte") }, select: { ownerId: true } });
  if (!owner) return { error: tr("Keine Berechtigung.") };
  const dup = await contactDuplicateError(tr, owner.ownerId, parsed.data, id);
  if (dup) return { error: dup.error };
  const res = await db.contact.updateMany({ where: { id, ...canEdit(user, "kontakte") }, data: parsed.data });
  if (res.count === 0) return { error: tr("Keine Berechtigung.") };
  await logActivity({
    actor: user,
    action: "geaendert",
    area: "kontakte",
    title: `${parsed.data.firstName} ${parsed.data.lastName ?? ""}`.trim(),
    targetId: id,
  });
  revalidatePath("/kontakte");
  redirect(`/kontakte/${id}`);
}

export async function deleteContact(id: string) {
  const user = await requirePermission("kontakte.anlegen");
  const c = await db.contact.findFirst({ where: { id, ...canDelete(user, "kontakte") } });
  if (c) {
    await db.contact.delete({ where: { id } });
    await logActivity({
      actor: user,
      action: "geloescht",
      area: "kontakte",
      title: `${c.firstName} ${c.lastName}`.trim(),
      targetId: id,
    });
  }
  revalidatePath("/kontakte");
  redirect("/kontakte");
}

/** Team-Kontakt (anderer Nutzer der App) für mich als Favorit markieren oder die Markierung entfernen. */
export async function toggleTeamFavorite(memberId: string) {
  const user = await requirePermission("kontakte.sehen");
  const me = await db.user.findUnique({ where: { id: user.id }, select: { favoriteTeam: true } });
  const current = me?.favoriteTeam ?? [];
  const next = current.includes(memberId) ? current.filter((x) => x !== memberId) : [...current, memberId];
  await db.user.update({ where: { id: user.id }, data: { favoriteTeam: next } });
  revalidatePath("/kontakte");
  revalidatePath(`/kontakte/team/${memberId}`);
  revalidatePath("/");
}

/**
 * Kontakt direkt aus dem Termin-Dialog anlegen (Popup). Vor- und Nachname sind Pflicht.
 * Liefert die neue Auswahl-Option statt weiterzuleiten.
 */
export async function createContactQuick(
  input: Record<string, string>,
): Promise<
  | { error: string; existing?: { id: string; label: string; sub: string | null } }
  | { option: { id: string; label: string; sub: string | null } }
> {
  const tr = await getT();
  const user = await requirePermission("kontakte.anlegen");
  const parsed = contactSchema
    .extend({ lastName: z.string().trim().min(1, tr("Bitte einen Nachnamen eingeben.")).max(100) })
    // Nicht ausgefüllte Felder fehlen im Popup ganz; wie leere Formularfelder behandeln
    .safeParse({
      ...Object.fromEntries(["company", "position", "email", "phone", "mobile", "street", "postalCode", "city", "notes"].map((k) => [k, ""])),
      ...input,
    });
  if (!parsed.success) return { error: tr(parsed.error.issues[0].message) };
  const dup = await contactDuplicateError(tr, user.id, parsed.data);
  if (dup) {
    // Vorhandenen Kontakt zum Verknüpfen anbieten statt einen zweiten anzulegen
    const e = await db.contact.findUnique({ where: { id: dup.id } });
    return { error: dup.error, ...(e && { existing: optionOf(e) }) };
  }
  const c = await db.contact.create({ data: { ...parsed.data, ownerId: user.id } });
  const label = `${c.firstName} ${c.lastName}`.trim();
  await logActivity({ actor: user, action: "angelegt", area: "kontakte", title: label, targetId: c.id });
  revalidatePath("/kontakte");
  return { option: optionOf(c) };
}

function optionOf(c: { id: string; firstName: string; lastName: string; company: string | null; postalCode: string | null; city: string | null }) {
  return {
    id: c.id,
    label: `${c.firstName} ${c.lastName}`.trim(),
    sub: [c.company, [c.postalCode, c.city].filter(Boolean).join(" ")].filter(Boolean).join(" · ") || null,
  };
}
