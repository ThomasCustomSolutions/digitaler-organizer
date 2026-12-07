/** Bereiche der Übersicht, die jeder Nutzer ein- und ausblenden, verschieben und in der Größe ändern kann. */
export const WIDGETS = [
  // Standard: „Dein Tag“ und Schnellaktionen über die ganze Breite, darunter Kennzahlen neben Wetter
  { key: "tag", label: "Dein Tag", size: "l" },
  { key: "schnell", label: "Schnellaktionen", size: "l" },
  { key: "zahlen", label: "Kennzahlen", size: "m" },
  { key: "wetter", label: "Wetter", size: "m" },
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

/**
 * Gespeicherte eigene Auswertungen als Bereich: Schlüssel „bericht:<id>“.
 * Anders als die festen Bereiche sind sie nur sichtbar, solange sie im Layout stehen (Auswahl unter „Anpassen“).
 */
export type ReportWidget = `bericht:${string}`;
export type WidgetKey = Widget | ReportWidget;
export const REPORT_WIDGET_PREFIX = "bericht:";
export const isReportWidget = (v: string): v is ReportWidget => /^bericht:[A-Za-z0-9_-]{1,40}$/.test(v);
export const reportWidgetKey = (id: string): ReportWidget => `bericht:${id}`;
export const reportIdOf = (k: ReportWidget) => k.slice(REPORT_WIDGET_PREFIX.length);
/** Höchstens so viele Auswertungen gleichzeitig auf der Übersicht */
export const MAX_REPORT_WIDGETS = 12;

export type LayoutItem = { key: WidgetKey; size: Size };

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
      if (typeof key !== "string" || out.some((o) => o.key === key)) continue;
      if (isWidget(key)) out.push({ key, size: isSize(size) ? size : WIDGETS.find((w) => w.key === key)!.size });
      else if (isReportWidget(key) && out.filter((o) => isReportWidget(o.key)).length < MAX_REPORT_WIDGETS)
        out.push({ key, size: isSize(size) ? size : "m" });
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

/**
 * Standard-Layout für „Zurücksetzen“: feste Bereiche in Standard-Reihenfolge und -Größe,
 * eigene Auswertungen bleiben in mittlerer Größe hinten auf der Übersicht.
 */
export function defaultLayout(current: LayoutItem[] = []): LayoutItem[] {
  return [
    ...WIDGETS.map((w) => ({ key: w.key, size: w.size }) as LayoutItem),
    ...current.filter((l) => isReportWidget(l.key)).map((l) => ({ key: l.key, size: "m" }) as LayoutItem),
  ];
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

/** Stunde (0–23) in der Zeitzone der App (Server-TZ, Standard Europe/Berlin), unabhängig von der Rechner-Zeitzone. */
export function hourIn(now: Date, timeZone = process.env.TZ || "Europe/Berlin") {
  try {
    const part = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).formatToParts(now).find((p) => p.type === "hour");
    return part ? Number(part.value) % 24 : now.getHours();
  } catch {
    return now.getHours();
  }
}

/**
 * Begrüßung nach Tageszeit: 5–11 Uhr „Guten Morgen“, 11–18 Uhr „Hallo“, 18–23 Uhr „Guten Abend“,
 * nachts (23–5 Uhr) „Gute Nacht“. Vorher galt alles vor 11 Uhr als Morgen, also auch 1:28 Uhr.
 */
export function greeting(now: Date, tr: (k: string) => string = (k) => k) {
  const h = hourIn(now);
  return tr(h >= 5 && h < 11 ? "Guten Morgen" : h >= 11 && h < 18 ? "Hallo" : h >= 18 && h < 23 ? "Guten Abend" : "Gute Nacht");
}
