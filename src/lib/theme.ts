export const themes = [
  { value: "system", label: "System" },
  { value: "hell", label: "Hell" },
  { value: "dunkel", label: "Dunkel" },
  { value: "linovation", label: "Linovation" },
] as const;

export type Theme = (typeof themes)[number]["value"];
export const THEME_COOKIE = "theme";
/** Gilt, solange auf dem Gerät noch nichts gewählt wurde (auch auf der Anmeldeseite). Eine Wahl bleibt erhalten. */
export const DEFAULT_THEME: Theme = "linovation";

/** Frühere Theme-Werte, die noch in gespeicherten Cookies stehen können. */
const legacy: Record<string, Theme> = {
  cockpit: "linovation", // umbenannt in „Linovation“ (1.16.0)
  augenkrebs: "system", // Theme entfernt (1.16.0): zurück auf Standard
};

export function parseTheme(v: string | undefined): Theme {
  if (v && v in legacy) return legacy[v];
  return themes.some((t) => t.value === v) ? (v as Theme) : DEFAULT_THEME;
}

/** true, wenn der gespeicherte Cookie-Wert ein alter Name ist und neu geschrieben werden sollte. */
export function isLegacyTheme(v: string | undefined): boolean {
  return !!v && v in legacy;
}
