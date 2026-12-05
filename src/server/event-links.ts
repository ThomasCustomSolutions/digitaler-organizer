import "server-only";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { canSee } from "@/server/access";
import type { LinkOption } from "@/components/link-picker";

type ContactLike = {
  id: string;
  firstName: string;
  lastName: string;
  company: string | null;
  postalCode?: string | null;
  city?: string | null;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
};
type DocLike = { id: string; name: string; folder: string };

export const contactOption = (c: ContactLike): LinkOption => ({
  id: c.id,
  label: `${c.firstName} ${c.lastName}`.trim(),
  sub: [c.company, [c.postalCode, c.city].filter(Boolean).join(" ")].filter(Boolean).join(" · ") || null,
  // Zusätzlich durchsuchbar (PLZ, Ort, E-Mail, Telefon), wird nicht angezeigt
  search: [c.email, c.phone, c.mobile].filter(Boolean).join(" "),
});
export const documentOption = (d: DocLike): LinkOption => ({ id: d.id, label: d.name, sub: d.folder || null });

const contactSelect = {
  id: true,
  firstName: true,
  lastName: true,
  company: true,
  postalCode: true,
  city: true,
  email: true,
  phone: true,
  mobile: true,
} as const;
const docSelect = { id: true, name: true, folder: true } as const;

/** Auswahl für den Termin-Dialog: alle Kontakte und Dokumente, die der Nutzer sehen darf. */
export async function linkOptions(user: Actor) {
  const [contacts, documents] = await Promise.all([
    can(user, "kontakte.sehen")
      ? db.contact.findMany({
          where: canSee(user, "kontakte"),
          select: contactSelect,
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        })
      : null,
    can(user, "dokumente.sehen")
      ? db.document.findMany({ where: canSee(user, "dokumente"), select: docSelect, orderBy: { name: "asc" } })
      : null,
  ]);
  return { contacts: contacts?.map(contactOption) ?? null, documents: documents?.map(documentOption) ?? null };
}

/** Verknüpfte Einträge eines Termins, aber nur die, die dieser Nutzer sehen darf. */
export async function visibleLinks(user: Actor, eventId: string) {
  const [contacts, documents] = await Promise.all([
    can(user, "kontakte.sehen")
      ? db.contact.findMany({
          where: { AND: [canSee(user, "kontakte"), { events: { some: { id: eventId } } }] },
          select: contactSelect,
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        })
      : [],
    can(user, "dokumente.sehen")
      ? db.document.findMany({
          where: { AND: [canSee(user, "dokumente"), { events: { some: { id: eventId } } }] },
          select: docSelect,
          orderBy: { name: "asc" },
        })
      : [],
  ]);
  return { contacts: contacts.map(contactOption), documents: documents.map(documentOption) };
}

const ids = (formData: FormData, key: string) =>
  [...new Set(formData.getAll(key).filter((v): v is string => typeof v === "string" && v.length > 0))].slice(0, 100);

/**
 * Neue Verknüpfungen aus dem Formular. Es zählen nur ids, die der Nutzer sehen darf.
 * Beim Bearbeiten bleiben Verknüpfungen erhalten, die der Nutzer nicht sieht
 * (z. B. private Kontakte des Besitzers), damit sie nicht versehentlich verloren gehen.
 */
export async function linksFromForm(user: Actor, formData: FormData, eventId?: string) {
  const [contacts, documents] = await Promise.all([
    can(user, "kontakte.sehen")
      ? db.contact.findMany({
          where: { AND: [canSee(user, "kontakte"), { id: { in: ids(formData, "contactIds") } }] },
          select: { id: true },
        })
      : [],
    can(user, "dokumente.sehen")
      ? db.document.findMany({
          where: { AND: [canSee(user, "dokumente"), { id: { in: ids(formData, "documentIds") } }] },
          select: { id: true },
        })
      : [],
  ]);
  let hiddenContacts: { id: string }[] = [];
  let hiddenDocs: { id: string }[] = [];
  if (eventId) {
    const linked = await db.event.findUnique({
      where: { id: eventId },
      select: { contacts: { select: { id: true } }, documents: { select: { id: true } } },
    });
    const [seeC, seeD] = await Promise.all([
      db.contact.findMany({
        where: { AND: [canSee(user, "kontakte"), { events: { some: { id: eventId } } }] },
        select: { id: true },
      }),
      db.document.findMany({
        where: { AND: [canSee(user, "dokumente"), { events: { some: { id: eventId } } }] },
        select: { id: true },
      }),
    ]);
    const vc = new Set(seeC.map((x) => x.id));
    const vd = new Set(seeD.map((x) => x.id));
    hiddenContacts = (linked?.contacts ?? []).filter((x) => !vc.has(x.id));
    hiddenDocs = (linked?.documents ?? []).filter((x) => !vd.has(x.id));
  }
  return { contacts: [...contacts, ...hiddenContacts], documents: [...documents, ...hiddenDocs] };
}
