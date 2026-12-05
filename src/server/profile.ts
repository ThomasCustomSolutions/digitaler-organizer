import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { fullName, isPrivateCapable, type PrivateCapable } from "@/lib/person";
import { toDateInput } from "@/lib/format";
import { hasRealEmail } from "@/lib/login-name";
import { personSchema } from "@/server/validation";
import type { PersonValues } from "@/components/person-fields";

/** Profilfelder aus dem Formular. Die E-Mail ist die Login-Adresse und wird hier nicht geändert. */
export const profileSchema = personSchema;

export const profileSelect = {
  name: true,
  email: true,
  firstName: true,
  lastName: true,
  company: true,
  position: true,
  phone: true,
  mobile: true,
  street: true,
  postalCode: true,
  city: true,
  birthday: true,
  privateFields: true,
  nameNeedsReview: true,
} as const;

type ProfileRec = Prisma.UserGetPayload<{ select: typeof profileSelect }>;

/** Werte für das Profilformular */
export function profileValues(u: ProfileRec): PersonValues {
  return {
    firstName: u.firstName,
    lastName: u.lastName,
    company: u.company ?? "",
    position: u.position ?? "",
    email: hasRealEmail(u.email) ? u.email : "",
    phone: u.phone ?? "",
    mobile: u.mobile ?? "",
    street: u.street ?? "",
    postalCode: u.postalCode ?? "",
    city: u.city ?? "",
    birthday: toDateInput(u.birthday),
  };
}

export const privateOf = (u: { privateFields: string[] }) => u.privateFields.filter(isPrivateCapable) as PrivateCapable[];

/** Kästchen „privat“ (Wert je Kästchen: ein oder mehrere Felder mit Komma) */
function parsePrivate(formData: FormData): PrivateCapable[] {
  return [...new Set(formData.getAll("private").flatMap((v) => String(v).split(",")).filter(isPrivateCapable))];
}

/**
 * Speichert die Profilfelder eines Nutzers. Der Anzeigename ("name", u. a. für Better Auth,
 * Avatare und Protokoll) wird aus Vor- und Nachname gebildet. Liefert den neuen Namen oder einen Fehlertext.
 */
export async function saveProfile(userId: string, formData: FormData): Promise<{ error: string } | { name: string }> {
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const name = fullName(parsed.data);
  await db.user.update({
    where: { id: userId },
    data: { ...parsed.data, name, nameNeedsReview: false, privateFields: parsePrivate(formData) },
  });
  return { name };
}

