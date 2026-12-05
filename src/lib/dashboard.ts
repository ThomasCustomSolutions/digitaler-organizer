/** Bereiche der Übersicht, die jeder Nutzer ein- und ausblenden, verschieben und in der Größe ändern kann. */
export const WIDGETS = [
  { key: "tag", label: "Dein Tag (mit Wetter)", size: "l" },
  { key: "zahlen", label: "Kennzahlen", size: "l" },
  { key: "schnell", label: "Schnellaktionen", size: "l" },
  { key: "termine", label: "Nächste Termine", size: "m" },
  { key: "aufgaben", label: "Meine Aufgaben", size: "m" },
  { key: "dokumente", label: "Zuletzt abgelegt", size: "m" },
  { key: "favoriten", label: "Favoriten", size: "m" },
  { key: "nachrichten", label: "Nachrichten", size: "l" },
] as const;

export type Widget = (typeof WIDGETS)[number]["key"];
export const isWidget = (v: string): v is Widget => WIDGETS.some((w) => w.key === v);
export const widgetLabel = (k: Widget) => WIDGETS.find((w) => w.key === k)!.label;

export const SIZES = [
  { key: "s", label: "Klein" },
  { key: "m", label: "Mittel" },
  { key: "l", label: "Groß" },
] as const;
export type Size = (typeof SIZES)[number]["key"];
const isSize = (v: unknown): v is Size => v === "s" || v === "m" || v === "l";

export type LayoutItem = { key: Widget; size: Size };

/**
 * Gespeichertes Layout (Reihenfolge + Größe) bereinigen: unbekannte Einträge fallen weg,
 * fehlende Bereiche kommen mit ihrer Standardgröße hinten dazu.
 */
export function normalizeLayout(raw: unknown): LayoutItem[] {
  const out: LayoutItem[] = [];
  if (Array.isArray(raw)) {
    for (const it of raw) {
      const key = (it as { key?: unknown })?.key;
      const size = (it as { size?: unknown })?.size;
      if (typeof key === "string" && isWidget(key) && !out.some((o) => o.key === key))
        out.push({ key, size: isSize(size) ? size : WIDGETS.find((w) => w.key === key)!.size });
    }
  }
  for (const w of WIDGETS) if (!out.some((o) => o.key === w.key)) out.push({ key: w.key, size: w.size });
  return out;
}

/** Wie viele Einträge ein Bereich je nach Größe zeigt. */
export const AMOUNT: Record<"termine" | "aufgaben" | "dokumente" | "favoriten" | "nachrichten", Record<Size, number>> = {
  termine: { s: 3, m: 6, l: 10 },
  aufgaben: { s: 4, m: 7, l: 12 },
  dokumente: { s: 3, m: 5, l: 10 },
  favoriten: { s: 4, m: 8, l: 14 },
  nachrichten: { s: 3, m: 6, l: 10 },
};

export function greeting(now: Date, tr: (k: string) => string = (k) => k) {
  const h = now.getHours();
  return tr(h < 11 ? "Guten Morgen" : h < 18 ? "Hallo" : "Guten Abend");
}
