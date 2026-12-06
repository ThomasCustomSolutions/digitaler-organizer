/**
 * Eigene Schnellfilter für Kontakte (gespeichert am Nutzer, Feld contactFilters).
 *
 * Ein Filter besteht aus Bedingungen „Feld – Vergleich – Wert“, z. B. „Vorname ist genau Kurt“,
 * „Ort enthält Hamm“ oder „Telefon beginnt mit 0234“. In der Adresse steht jede Bedingung
 * als eigener Parameter f=feld~vergleich~wert, m=oder verknüpft sie mit „oder“ statt „und“.
 */

export const FILTER_FIELDS = [
  "name",
  "firstName",
  "lastName",
  "company",
  "position",
  "email",
  "phone",
  "street",
  "postalCode",
  "city",
  "notes",
] as const;
export type FilterField = (typeof FILTER_FIELDS)[number];

export const FILTER_OPS = ["enthaelt", "beginnt", "endet", "gleich", "nicht", "leer", "nichtleer"] as const;
export type FilterOp = (typeof FILTER_OPS)[number];
/** Vergleiche, die keinen Wert brauchen */
export const NO_VALUE_OPS: FilterOp[] = ["leer", "nichtleer"];

export type FilterCond = { field: FilterField; op: FilterOp; value: string };

export type ContactFilterParams = {
  q?: string;
  ansicht?: string;
  /** Bedingungen, kodiert als feld~vergleich~wert */
  f?: string[];
  /** „oder“: mindestens eine Bedingung muss passen (Standard: alle) */
  m?: string;
};
export type ContactFilter = { id: string; name: string; params: ContactFilterParams };

const MAX_CONDS = 8;
const MAX_VALUE = 100;
const VIEWS = ["favoriten", "team", "kontakte"];

export const encodeCond = (c: FilterCond) => `${c.field}~${c.op}~${NO_VALUE_OPS.includes(c.op) ? "" : c.value}`;

export function decodeCond(s: string): FilterCond | null {
  const i = s.indexOf("~");
  const j = i < 0 ? -1 : s.indexOf("~", i + 1);
  if (j < 0) return null;
  const field = s.slice(0, i) as FilterField;
  const op = s.slice(i + 1, j) as FilterOp;
  const value = s.slice(j + 1).trim().slice(0, MAX_VALUE);
  if (!FILTER_FIELDS.includes(field) || !FILTER_OPS.includes(op)) return null;
  if (!NO_VALUE_OPS.includes(op) && !value) return null;
  return { field, op, value: NO_VALUE_OPS.includes(op) ? "" : value };
}

const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, MAX_VALUE) : "");
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? [v] : []);

/**
 * Nur bekannte, kurze Werte übernehmen. Die früheren Filter ort=/firma= (bis 1.20)
 * werden dabei zu Bedingungen „Ort/Firma ist genau …“ umgeschrieben.
 */
export function cleanParams(p: Record<string, unknown>): ContactFilterParams {
  const out: ContactFilterParams = {};
  const q = str(p.q);
  if (q) out.q = q;
  const view = str(p.ansicht);
  if (VIEWS.includes(view)) out.ansicht = view;
  const conds = list(p.f).map(decodeCond).filter((c): c is FilterCond => !!c);
  const ort = str(p.ort);
  const firma = str(p.firma);
  if (ort) conds.push({ field: "city", op: "gleich", value: ort });
  if (firma) conds.push({ field: "company", op: "gleich", value: firma });
  const f = [...new Set(conds.map(encodeCond))].slice(0, MAX_CONDS);
  if (f.length) out.f = f;
  if (f.length > 1 && str(p.m) === "oder") out.m = "oder";
  return out;
}

export const condsOf = (p: ContactFilterParams) => (p.f ?? []).map(decodeCond).filter((c): c is FilterCond => !!c);

export function parseFilters(v: unknown): ContactFilter[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((f): f is ContactFilter => !!f && typeof f === "object" && typeof f.id === "string" && typeof f.name === "string")
    .map((f) => ({ id: f.id, name: f.name.slice(0, 40), params: cleanParams((f.params ?? {}) as Record<string, unknown>) }))
    .slice(0, 30);
}

export function filterQuery(p: ContactFilterParams) {
  const qs = new URLSearchParams();
  if (p.q) qs.set("q", p.q);
  if (p.ansicht && p.ansicht !== "alle") qs.set("ansicht", p.ansicht);
  for (const c of p.f ?? []) qs.append("f", c);
  if (p.m === "oder" && (p.f?.length ?? 0) > 1) qs.set("m", "oder");
  return qs.toString();
}

// ---------------------------------------------------------------------------
// Prüfen, ob ein Kontakt oder Teammitglied zu den Bedingungen passt
// ---------------------------------------------------------------------------

type Person = Partial<Record<"name" | "firstName" | "lastName" | "company" | "position" | "email" | "phone" | "mobile" | "street" | "postalCode" | "city" | "notes", string | null>>;

const lower = (s: string) => s.trim().toLocaleLowerCase("de");
/** Telefonnummern ohne Leer- und Trennzeichen vergleichen, +49/0049 wie 0 behandeln */
const phoneNorm = (s: string) => {
  const d = s.replace(/[\s\-/().]/g, "");
  return d.startsWith("+49") ? `0${d.slice(3)}` : d.startsWith("0049") ? `0${d.slice(4)}` : d;
};

function valuesOf(p: Person, field: FilterField): string[] {
  if (field === "name") return [p.name ?? "", [p.firstName, p.lastName].filter(Boolean).join(" ")];
  if (field === "phone") return [p.phone ?? "", p.mobile ?? ""];
  return [p[field] ?? ""];
}

function test(p: Person, c: FilterCond): boolean {
  const norm = c.field === "phone" ? (s: string) => lower(phoneNorm(s)) : lower;
  const vals = valuesOf(p, c.field).map(norm).filter(Boolean);
  const needle = norm(c.value);
  switch (c.op) {
    case "leer":
      return vals.length === 0;
    case "nichtleer":
      return vals.length > 0;
    case "nicht":
      return !vals.some((v) => v.includes(needle));
    case "beginnt":
      return vals.some((v) => v.startsWith(needle));
    case "endet":
      return vals.some((v) => v.endsWith(needle));
    case "gleich":
      return vals.some((v) => v === needle);
    default:
      return vals.some((v) => v.includes(needle));
  }
}

export function matchesFilter(p: Person, conds: FilterCond[], mode?: string) {
  if (conds.length === 0) return true;
  return mode === "oder" ? conds.some((c) => test(p, c)) : conds.every((c) => test(p, c));
}
