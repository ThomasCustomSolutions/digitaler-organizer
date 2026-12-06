import "server-only";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { canSee, canSeeDocument } from "@/server/access";
import type { LinkOption } from "@/components/link-picker";
import { folderPaths } from "@/server/folders";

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
type DocLike = { id: string; name: string; folderId: string | null; isTemplate?: boolean; forAll?: boolean; ownerId?: string; owner?: { name: string } };

export const contactOption = (c: ContactLike): LinkOption => ({
  id: c.id,
  label: `${c.firstName} ${c.lastName}`.trim(),
  sub: [c.company, [c.postalCode, c.city].filter(Boolean).join(" ")].filter(Boolean).join(" · ") || null,
  // Zusätzlich durchsuchbar (PLZ, Ort, E-Mail, Telefon), wird nicht angezeigt
  search: [c.email, c.phone, c.mobile].filter(Boolean).join(" "),
  email: c.email ?? null,
  phone: c.mobile || c.phone || null,
});
/** Dokument als Auswahl-Option; `path` ist der Ordnerpfad (für die Baumansicht beim Anhängen). */
export const documentOption = (d: DocLike, paths: Map<string, string> = new Map(), meId?: string): LinkOption => {
  const path = d.folderId ? (paths.get(d.folderId) ?? "") : "";
  return {
    id: d.id,
    label: d.name,
    sub: d.isTemplate ? "Vorlage" : d.forAll ? "Für alle" : path || null,
    path: d.isTemplate ? null : path,
    // Gruppe für die Ordner-Ansicht: eigene Ablage, Ablage anderer (geteilt) oder Vorlagen
    group: d.isTemplate ? "vorlagen" : d.forAll ? "alle" : !d.ownerId || d.ownerId === meId ? "mine" : "shared",
    groupName: d.owner?.name,
  };
};

/** Mehrere Dokumente mit ihren Ordnerpfaden als Optionen. */
export async function documentOptions(docs: DocLike[], meId?: string) {
  const paths = await folderPaths(docs.map((d) => d.folderId));
  return docs.map((d) => documentOption(d, paths, meId));
}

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
const docSelect = { id: true, name: true, folderId: true, isTemplate: true, forAll: true, ownerId: true, owner: { select: { name: true } } } as const;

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
      ? db.document.findMany({ where: canSeeDocument(user), select: docSelect, orderBy: { name: "asc" } })
      : null,
  ]);
  return { contacts: contacts?.map(contactOption) ?? null, documents: documents ? await documentOptions(documents, user.id) : null };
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
          where: { AND: [canSeeDocument(user), { events: { some: { id: eventId } } }] },
          select: docSelect,
          orderBy: { name: "asc" },
        })
      : [],
  ]);
  return {
    contacts: contacts.map(contactOption),
    documents: await documentOptions(documents, user.id),
    lockedDocuments: await lockedDocuments(user, { events: { some: { id: eventId } } }, documents.length),
  };
}

/**
 * Anhänge, die der Nutzer nicht sehen darf: nur Anzahl und Besitzer, kein Dateiname.
 * So weiß man, dass es Unterlagen gibt, und wen man fragen kann.
 */
export async function lockedDocuments(user: Actor, link: object, visibleCount: number) {
  if (!can(user, "dokumente.sehen")) return [];
  const all = await db.document.findMany({ where: link, select: { id: true, owner: { select: { name: true } } } });
  if (all.length <= visibleCount) return [];
  const visible = new Set(
    (await db.document.findMany({ where: { AND: [canSeeDocument(user), link] }, select: { id: true } })).map((d) => d.id),
  );
  const byOwner = new Map<string, number>();
  for (const d of all) if (!visible.has(d.id)) byOwner.set(d.owner.name, (byOwner.get(d.owner.name) ?? 0) + 1);
  return [...byOwner].map(([owner, count]) => ({ owner, count }));
}

/** Auswahl und sichtbare Anhänge einer Aufgabe. */
export async function todoDocumentLinks(user: Actor, todoId: string) {
  if (!can(user, "dokumente.sehen")) return null;
  const link = { todos: { some: { id: todoId } } };
  const [options, selected] = await Promise.all([
    db.document.findMany({ where: canSeeDocument(user), select: docSelect, orderBy: { name: "asc" } }),
    db.document.findMany({ where: { AND: [canSeeDocument(user), link] }, select: docSelect, orderBy: { name: "asc" } }),
  ]);
  return {
    options: await documentOptions(options, user.id),
    selected: await documentOptions(selected, user.id),
    locked: await lockedDocuments(user, link, selected.length),
  };
}

/** Dokument-ids aus dem Formular, die der Nutzer sehen darf, plus bestehende, die er nicht sieht. */
export async function documentIdsFromForm(user: Actor, formData: FormData, link?: object) {
  if (!can(user, "dokumente.sehen")) return null;
  const chosen = await db.document.findMany({
    where: { AND: [canSeeDocument(user), { id: { in: ids(formData, "documentIds") } }] },
    select: { id: true },
  });
  let hidden: { id: string }[] = [];
  if (link) {
    const [all, seen] = await Promise.all([
      db.document.findMany({ where: link, select: { id: true } }),
      db.document.findMany({ where: { AND: [canSeeDocument(user), link] }, select: { id: true } }),
    ]);
    const v = new Set(seen.map((x) => x.id));
    hidden = all.filter((x) => !v.has(x.id));
  }
  return [...chosen, ...hidden];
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
          where: { AND: [canSeeDocument(user), { id: { in: ids(formData, "documentIds") } }] },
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
        where: { AND: [canSeeDocument(user), { events: { some: { id: eventId } } }] },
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
