/**
 * Personenfelder, die Kontakte und Nutzerprofile gemeinsam haben. Einmal definiert,
 * damit Formulare, Team-Ansicht, Suche und REST-API nicht auseinanderlaufen.
 */
export const PERSON_FIELDS = [
  "firstName",
  "lastName",
  "company",
  "position",
  "email",
  "phone",
  "mobile",
  "street",
  "postalCode",
  "city",
  "birthday",
] as const;
export type PersonField = (typeof PERSON_FIELDS)[number];

/** Profilfelder, deren Sichtbarkeit ein Nutzer wählen kann (Name ist immer sichtbar, die Login-E-Mail auch). */
export const PRIVATE_CAPABLE = ["company", "position", "phone", "mobile", "street", "postalCode", "city", "birthday"] as const;
export type PrivateCapable = (typeof PRIVATE_CAPABLE)[number];
/** Standard für neue Konten: Privatadresse und Geburtstag nur für einen selbst und Admins */
export const DEFAULT_PRIVATE: PrivateCapable[] = ["street", "postalCode", "city", "birthday"];

export const isPrivateCapable = (v: string): v is PrivateCapable => (PRIVATE_CAPABLE as readonly string[]).includes(v);

/** Anzeigename aus Vor- und Nachname */
export const fullName = (p: { firstName: string; lastName?: string | null }) =>
  [p.firstName, p.lastName].map((s) => s?.trim()).filter(Boolean).join(" ");

/** Vorname für Begrüßungen; fällt auf das erste Wort des Namens zurück */
export const firstNameOf = (p: { firstName?: string | null; name: string }) =>
  p.firstName?.trim() || p.name.trim().split(/\s+/)[0] || p.name;

/** Kurzzeile unter dem Namen in Listen (gleich für Kontakte und Team) */
export const personSummary = (p: { company?: string | null; position?: string | null; email?: string | null; phone?: string | null; mobile?: string | null }) =>
  [p.position, p.company, p.email, p.mobile ?? p.phone].filter(Boolean).join(" · ");
