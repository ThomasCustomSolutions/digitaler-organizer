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

export const PERMISSIONS = [
  ...MODULES.flatMap((m) => [
    { key: `${m.key}.sehen`, group: m.label, label: "Ansehen", hint: `Eigene und freigegebene ${m.noun} sehen` },
    { key: `${m.key}.anlegen`, group: m.label, label: "Anlegen und bearbeiten", hint: `${m.noun} anlegen, eigene löschen, freigegebene bearbeiten` },
    { key: `${m.key}.alle`, group: m.label, label: "Alle verwalten", hint: `${m.noun} aller Nutzer sehen, bearbeiten und löschen` },
  ]),
  { key: "teilen", group: "Allgemein", label: "Freigeben", hint: "Eigene Einträge für andere Nutzer freigeben" },
  { key: "vorlagen", group: "Allgemein", label: "Vorlagen pflegen", hint: "Zentrale Vorlagen (z. B. von HR) hochladen, ändern und löschen" },
] as const;

export type Perm = (typeof PERMISSIONS)[number]["key"];

const ALL = PERMISSIONS.map((p) => p.key) as Perm[];

export const ROLE_DEFAULTS: Record<string, Perm[]> = {
  admin: ALL,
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
