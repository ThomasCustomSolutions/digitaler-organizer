export const themes = [
  { value: "system", label: "System" },
  { value: "hell", label: "Hell" },
  { value: "dunkel", label: "Dunkel" },
  { value: "cockpit", label: "Cockpit" },
  { value: "augenkrebs", label: "Absolut geisteskranker lustiger Augenkrebs" },
] as const;

export type Theme = (typeof themes)[number]["value"];
export const THEME_COOKIE = "theme";

export function parseTheme(v: string | undefined): Theme {
  return themes.some((t) => t.value === v) ? (v as Theme) : "system";
}
