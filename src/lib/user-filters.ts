/** Schnellfilter der Nutzerverwaltung (Adresse ?filter=…) */
export const USER_FILTERS = {
  alle: "Alle",
  admin: "Administratoren",
  user: "Nutzer",
  guest: "Gäste",
  gesperrt: "Gesperrt",
  rechte: "Eigene Rechte",
  passwort: "Passwort offen",
  pruefen: "Name prüfen",
  inaktiv: "Inaktiv",
} as const;
export type UserFilterKey = keyof typeof USER_FILTERS;
