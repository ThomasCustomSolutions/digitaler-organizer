/** Bereiche der Übersicht, die jeder Nutzer ein- und ausblenden kann. */
export const WIDGETS = [
  { key: "tag", label: "Dein Tag (mit Wetter)" },
  { key: "zahlen", label: "Kennzahlen" },
  { key: "schnell", label: "Schnellaktionen" },
  { key: "termine", label: "Nächste Termine" },
  { key: "aufgaben", label: "Meine Aufgaben" },
  { key: "dokumente", label: "Zuletzt abgelegt" },
  { key: "favoriten", label: "Favoriten" },
  { key: "nachrichten", label: "Nachrichten" },
] as const;

export type Widget = (typeof WIDGETS)[number]["key"];
export const isWidget = (v: string): v is Widget => WIDGETS.some((w) => w.key === v);
