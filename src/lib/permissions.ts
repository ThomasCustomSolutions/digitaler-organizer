/**
 * Einzelrechte. Jede Rolle hat Standardrechte, ein Admin kann sie pro Nutzer
 * an- und ausschalten. Admins haben immer alle Rechte (kein Aussperren möglich).
 */
export const MODULES = [
  { key: "kalender", label: "Kalender", noun: "Termine" },
  { key: "aufgaben", label: "Aufgaben", noun: "Listen und Aufgaben" },
  { key: "kontakte", label: "Kontakte", noun: "Kontakte" },
  { key: "dokumente", label: "Dokumente", noun: "Dokumente" },
] as const;

export type Module = (typeof MODULES)[number]["key"];

/**
 * Bereiche der REST-API (/api/v1). Zugriff gibt es nur mit API-Recht des Bereichs
 * (lesen = abrufen/exportieren, schreiben = anlegen/ändern/löschen/importieren).
 * Die normalen Datenrechte oben gelten zusätzlich.
 */
export const API_AREAS = [
  { key: "kalender", label: "Termine", write: true },
  { key: "aufgaben", label: "Aufgaben und Listen", write: true },
  { key: "kontakte", label: "Kontakte", write: true },
  { key: "dokumente", label: "Dokumente", write: true },
  // Räume pflegt nur der Admin, daher nur Lesen freigebbar
  { key: "raeume", label: "Räume", write: false },
] as const;
export type ApiArea = (typeof API_AREAS)[number]["key"];

export const PERMISSIONS = [
  ...MODULES.flatMap((m) => [
    { key: `${m.key}.sehen`, group: m.label, label: "Ansehen", hint: `Eigene und freigegebene ${m.noun} sehen` },
    { key: `${m.key}.anlegen`, group: m.label, label: "Anlegen und bearbeiten", hint: `${m.noun} anlegen, eigene löschen, freigegebene bearbeiten` },
    { key: `${m.key}.alle`, group: m.label, label: "Alle verwalten", hint: `${m.noun} aller Nutzer sehen, bearbeiten und löschen` },
  ]),
  { key: "teilen", group: "Allgemein", label: "Freigeben", hint: "Eigene Einträge für andere Nutzer freigeben" },
  { key: "vorlagen", group: "Allgemein", label: "Vorlagen pflegen", hint: "Zentrale Vorlagen (z. B. von HR) hochladen, ändern und löschen" },
  ...API_AREAS.flatMap((a) => [
    { key: `api.${a.key}.lesen`, group: "API-Zugriff", label: `${a.label}: lesen und exportieren`, hint: "Über API-Schlüssel abrufen, auch als JSON/CSV exportieren" },
    ...(a.write
      ? [{ key: `api.${a.key}.schreiben`, group: "API-Zugriff", label: `${a.label}: schreiben und importieren`, hint: "Über API-Schlüssel anlegen, ändern, löschen und importieren" }]
      : []),
  ]),
] as const;

export type Perm = (typeof PERMISSIONS)[number]["key"];

const ALL = PERMISSIONS.map((p) => p.key) as Perm[];

export const ROLE_DEFAULTS: Record<string, Perm[]> = {
  admin: ALL,
  // API-Zugriff hat standardmäßig nur der Admin; Nutzer und Gäste bekommen ihn per Einzelrecht
  user: [...MODULES.flatMap((m) => [`${m.key}.sehen`, `${m.key}.anlegen`] as Perm[]), "teilen"],
  guest: [],
};

export const ROLE_LABELS: Record<string, string> = { admin: "Admin", user: "Nutzer", guest: "Gast" };

export function isPerm(v: string): v is Perm {
  return (ALL as string[]).includes(v);
}

/** Ergänzt abgeleitete Rechte: "alle" schließt "anlegen" ein, "anlegen" schließt "sehen" ein. */
export function normalize(perms: Iterable<string>): Set<Perm> {
  const set = new Set([...perms].filter(isPerm));
  for (const m of MODULES) {
    if (set.has(`${m.key}.alle`)) set.add(`${m.key}.anlegen`);
    if (set.has(`${m.key}.anlegen`)) set.add(`${m.key}.sehen`);
  }
  for (const a of API_AREAS) if (set.has(`api.${a.key}.schreiben` as Perm)) set.add(`api.${a.key}.lesen` as Perm);
  return set;
}

export function effectivePermissions(u: {
  role?: string | null;
  permissions?: string[] | null;
  customPermissions?: boolean | null;
}): Set<Perm> {
  const role = u.role ?? "user";
  if (role === "admin") return new Set(ALL);
  return normalize(u.customPermissions ? (u.permissions ?? []) : (ROLE_DEFAULTS[role] ?? []));
}
