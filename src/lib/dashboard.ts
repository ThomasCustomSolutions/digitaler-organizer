/** Bereiche der Übersicht, die jeder Nutzer ein- und ausblenden, verschieben und in der Größe ändern kann. */
export const WIDGETS = [
  { key: "tag", label: "Dein Tag", size: "m" },
  { key: "wetter", label: "Wetter", size: "m" },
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
  // Bis 1.17: „Dein Tag“ enthielt das Wetter. Fehlt „Wetter“, kommt es direkt hinter „Dein Tag“,
  // und ein großes „Dein Tag“ wird halbiert, damit beide nebeneinander stehen.
  const legacy = Array.isArray(raw) && raw.length > 0 && !raw.some((it) => (it as { key?: unknown })?.key === "wetter");
  if (Array.isArray(raw)) {
    for (const it of raw) {
      const key = (it as { key?: unknown })?.key;
      const size = (it as { size?: unknown })?.size;
      if (typeof key === "string" && isWidget(key) && !out.some((o) => o.key === key))
        out.push({ key, size: isSize(size) ? size : WIDGETS.find((w) => w.key === key)!.size });
    }
    if (legacy) {
      const i = out.findIndex((o) => o.key === "tag");
      if (i >= 0) {
        if (out[i].size === "l") out[i] = { key: "tag", size: "m" };
        out.splice(i + 1, 0, { key: "wetter", size: out[i].size });
      }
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

/** Bis 1.17 gab es kein eigenes „Wetter“: War „Dein Tag“ ausgeblendet, bleibt auch das Wetter aus. */
export function normalizeHidden(hidden: string[], rawLayout: unknown): Widget[] {
  const out = hidden.filter(isWidget);
  const known = Array.isArray(rawLayout) && rawLayout.some((it) => (it as { key?: unknown })?.key === "wetter");
  if (!known && out.includes("tag") && !out.includes("wetter")) out.push("wetter");
  return out;
}

export function greeting(now: Date, tr: (k: string) => string = (k) => k) {
  const h = now.getHours();
  return tr(h < 11 ? "Guten Morgen" : h < 18 ? "Hallo" : "Guten Abend");
}
