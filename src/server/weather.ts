import "server-only";
import { db } from "@/lib/db";

/**
 * Wetter ohne API-Schlüssel, mit Ausweich-Anbietern:
 * 1. Open-Meteo (weltweit)
 * 2. Bright Sky (Deutscher Wetterdienst, Deutschland und Grenzgebiete)
 * 3. letzte erfolgreiche Daten aus der Datenbank (überlebt Neustarts des Servers)
 *
 * Hintergrund: Render teilt sich ausgehende IP-Adressen mit vielen anderen Apps. Open-Meteo
 * drosselt diese IPs zeitweise mit HTTP 429 („Too Many Requests“), dann springt Bright Sky ein.
 */
export type DayForecast = {
  date: string;
  code: number;
  min: number;
  max: number;
  /** Regenwahrscheinlichkeit in % (bei Bright Sky nicht immer vorhanden) */
  rain: number | null;
  /** Niederschlagsmenge in mm (ältere gespeicherte Daten haben das Feld nicht) */
  precip?: number | null;
};
export type Weather = {
  temp: number;
  code: number;
  /** Wind in km/h und Luftfeuchte in %, falls vom Anbieter geliefert */
  wind?: number | null;
  humidity?: number | null;
  days: DayForecast[];
  /** Zeitpunkt des Abrufs (ms) – für „Stand …“, wenn nur alte Daten da sind */
  at: number;
  source: "open-meteo" | "brightsky";
};

/** Frische Daten so lange wiederverwenden, ohne neu zu fragen */
const TTL = 30 * 60 * 1000;
/** Alte Daten höchstens so lange als Ersatz anzeigen */
const MAX_STALE = 36 * 60 * 60 * 1000;
/** Nach einem Fehlschlag aller Anbieter so lange nicht erneut fragen (sonst wartet jede Seite) */
const RETRY_MS = 2 * 60 * 1000;
/** Open-Meteo nach HTTP 429 so lange überspringen und direkt den Ausweich-Anbieter nehmen */
const RATE_LIMIT_PAUSE = 30 * 60 * 1000;

const cache = new Map<string, Weather>();
const failedAt = new Map<string, number>();
const inflight = new Map<string, Promise<Weather | null>>();
let openMeteoPausedUntil = 0;

/** WMO-Wettercodes, zusammengefasst auf deutsche Kurzbeschreibungen und ein Symbol. */
export function describeWeather(code: number): {
  label: string;
  icon: "sun" | "cloud-sun" | "cloud" | "fog" | "rain" | "snow" | "storm";
} {
  if (code === 0) return { label: "klar", icon: "sun" };
  if (code <= 2) return { label: "leicht bewölkt", icon: "cloud-sun" };
  if (code === 3) return { label: "bedeckt", icon: "cloud" };
  if (code <= 48) return { label: "neblig", icon: "fog" };
  if (code <= 57) return { label: "Nieselregen", icon: "rain" };
  if (code <= 67) return { label: "Regen", icon: "rain" };
  if (code <= 77) return { label: "Schnee", icon: "snow" };
  if (code <= 82) return { label: "Regenschauer", icon: "rain" };
  if (code <= 86) return { label: "Schneeschauer", icon: "snow" };
  return { label: "Gewitter", icon: "storm" };
}

export function isFresh(w: Weather) {
  return Date.now() - w.at < TTL;
}

export function getWeather(lat: number, lon: number): Promise<Weather | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && isFresh(hit)) return Promise.resolve(hit);
  if (Date.now() - (failedAt.get(key) ?? 0) < RETRY_MS) return Promise.resolve(usable(hit));
  let p = inflight.get(key);
  if (!p) {
    p = loadWeather(key, lat, lon).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

function usable(w: Weather | null | undefined) {
  return w && Date.now() - w.at < MAX_STALE ? w : null;
}

async function loadWeather(key: string, lat: number, lon: number): Promise<Weather | null> {
  // Nach einem Neustart ist der Speicher leer: zuerst die gespeicherten Daten ansehen
  let saved = cache.get(key) ?? (await readSaved(key));
  if (saved) cache.set(key, saved);
  if (saved && isFresh(saved)) return saved;

  const errors: string[] = [];
  for (const [name, load] of [
    ["Open-Meteo", fromOpenMeteo],
    ["Bright Sky", fromBrightSky],
  ] as const) {
    try {
      const data = await load(lat, lon);
      cache.set(key, data);
      failedAt.delete(key);
      void writeSaved(key, data);
      if (errors.length) console.warn(`[wetter] ${errors.join("; ")} – ${name} eingesprungen`);
      return data;
    } catch (e) {
      errors.push(`${name}: ${(e as Error).message}`);
    }
  }
  failedAt.set(key, Date.now());
  saved = cache.get(key) ?? saved;
  console.warn(`[wetter] Kein Anbieter erreichbar (${errors.join("; ")})${saved ? ", zeige gespeicherte Daten" : ""}`);
  return usable(saved);
}

/** Abruf mit Zeitlimit; bei Netzwerkfehler oder 5xx einmal neu versuchen, bei 4xx nicht. */
async function getJson(url: URL, init: RequestInit = {}, timeouts = [5000, 7000]) {
  let last: Error = new Error("unbekannt");
  for (const ms of timeouts) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(ms), cache: "no-store" });
      if (res.ok) return await res.json();
      last = Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
      if (res.status < 500) break;
    } catch (e) {
      last = e as Error;
    }
  }
  throw last;
}

async function fromOpenMeteo(lat: number, lon: number): Promise<Weather> {
  if (Date.now() < openMeteoPausedUntil) throw new Error("pausiert nach HTTP 429");
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum",
    timezone: process.env.TZ || "Europe/Berlin",
    forecast_days: "5",
  }).toString();
  let j;
  try {
    j = await getJson(url);
  } catch (e) {
    if ((e as { status?: number }).status === 429) openMeteoPausedUntil = Date.now() + RATE_LIMIT_PAUSE;
    throw e;
  }
  const d = j.daily;
  return {
    temp: Math.round(j.current.temperature_2m),
    code: j.current.weather_code,
    wind: num(j.current.wind_speed_10m),
    humidity: num(j.current.relative_humidity_2m),
    days: (d.time as string[]).map((date, i) => ({
      date,
      code: d.weather_code[i],
      min: Math.round(d.temperature_2m_min[i]),
      max: Math.round(d.temperature_2m_max[i]),
      rain: d.precipitation_probability_max?.[i] ?? null,
      precip: num(d.precipitation_sum?.[i], 1),
    })),
    at: Date.now(),
    source: "open-meteo",
  };
}

/** Zahl gerundet (auf `digits` Nachkommastellen) oder null */
function num(v: unknown, digits = 0): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

type BrightSkyCurrent = {
  temperature: number | null;
  icon: string | null;
  relative_humidity?: number | null;
  wind_speed_10?: number | null;
  wind_speed_30?: number | null;
  wind_speed_60?: number | null;
};

type BrightSkyHour = {
  timestamp: string;
  temperature: number | null;
  icon: string | null;
  precipitation: number | null;
  precipitation_probability: number | null;
};

async function fromBrightSky(lat: number, lon: number): Promise<Weather> {
  const tz = process.env.TZ || "Europe/Berlin";
  const day = (offset: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(Date.now() + offset * 864e5));
  const base = { lat: String(lat), lon: String(lon) };
  const curUrl = new URL("https://api.brightsky.dev/current_weather");
  curUrl.search = new URLSearchParams(base).toString();
  const fcUrl = new URL("https://api.brightsky.dev/weather");
  fcUrl.search = new URLSearchParams({ ...base, date: day(0), last_date: day(5), tz }).toString();
  const [cur, fc] = await Promise.all([getJson(curUrl), getJson(fcUrl)]);
  return brightSkyToWeather(cur.weather, fc.weather, Date.now());
}

/** Bright-Sky-Symbole auf WMO-Codes abbilden, damit Anzeige und Texte gleich bleiben. */
export function brightSkyCode(icon: string | null | undefined): number {
  switch (icon) {
    case "clear-day":
    case "clear-night":
      return 0;
    case "partly-cloudy-day":
    case "partly-cloudy-night":
      return 2;
    case "fog":
      return 45;
    case "rain":
      return 63;
    case "sleet":
      return 67;
    case "snow":
      return 73;
    case "hail":
    case "thunderstorm":
      return 95;
    default:
      return 3; // cloudy, wind, unbekannt
  }
}

/** Stündliche Vorhersage zu Tageswerten zusammenfassen (Symbol aus den Stunden 7–20 Uhr). */
export function brightSkyToWeather(
  current: BrightSkyCurrent,
  hours: BrightSkyHour[],
  at: number,
): Weather {
  const byDay = new Map<string, BrightSkyHour[]>();
  for (const h of hours) {
    const date = h.timestamp.slice(0, 10); // Zeitstempel kommen bereits in der gewünschten Zeitzone
    if (!byDay.has(date)) byDay.set(date, []);
    byDay.get(date)!.push(h);
  }
  const days: DayForecast[] = [];
  for (const [date, list] of byDay) {
    const temps = list.map((h) => h.temperature).filter((t): t is number => t != null);
    if (list.length < 6 || !temps.length) continue; // z. B. nur die Mitternachtsstunde des letzten Tages
    const daytime = list.filter((h) => {
      const hour = Number(h.timestamp.slice(11, 13));
      return hour >= 7 && hour <= 20;
    });
    const codes = (daytime.length ? daytime : list).map((h) => brightSkyCode(h.icon));
    const sum = list.reduce((s, h) => s + (h.precipitation ?? 0), 0);
    const probs = list.map((h) => h.precipitation_probability).filter((p): p is number => p != null);
    let code: number;
    if (codes.includes(95)) code = 95;
    else if (codes.filter((c) => c === 73 || c === 67).length >= 2) code = 73;
    else if (codes.filter((c) => c === 63).length >= 2 || sum >= 3) code = 63;
    else {
      // häufigstes Symbol des Tages
      const count = new Map<number, number>();
      for (const c of codes) count.set(c, (count.get(c) ?? 0) + 1);
      code = [...count].sort((a, b) => b[1] - a[1])[0][0];
    }
    days.push({
      date,
      code,
      min: Math.round(Math.min(...temps)),
      max: Math.round(Math.max(...temps)),
      rain: probs.length ? Math.max(...probs) : null,
      precip: Math.round(sum * 10) / 10,
    });
  }
  if (current?.temperature == null) throw new Error("keine aktuellen Werte");
  return {
    temp: Math.round(current.temperature),
    code: brightSkyCode(current.icon),
    wind: num(current.wind_speed_10 ?? current.wind_speed_30 ?? current.wind_speed_60),
    humidity: num(current.relative_humidity),
    days: days.slice(0, 5),
    at,
    source: "brightsky",
  };
}

async function readSaved(key: string): Promise<Weather | null> {
  try {
    const row = await db.weatherCache.findUnique({ where: { key } });
    return row ? (row.data as unknown as Weather) : null;
  } catch {
    return null;
  }
}

async function writeSaved(key: string, data: Weather) {
  try {
    const json = data as unknown as object;
    await db.weatherCache.upsert({ where: { key }, create: { key, data: json }, update: { data: json } });
  } catch (e) {
    console.warn("[wetter] Zwischenspeichern fehlgeschlagen:", (e as Error).message);
  }
}

/** Ortsname in Koordinaten umwandeln (Open-Meteo Geocoding, ersatzweise Photon/OpenStreetMap). */
export async function findPlace(name: string) {
  try {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.search = new URLSearchParams({ name, count: "1", language: "de", format: "json" }).toString();
    const r = (await getJson(url, {}, [5000])).results?.[0];
    return r ? { name: String(r.name), lat: Number(r.latitude), lon: Number(r.longitude) } : null;
  } catch (e) {
    console.warn("[wetter] Open-Meteo-Ortssuche:", (e as Error).message, "– versuche Photon");
  }
  const url = new URL("https://photon.komoot.io/api/");
  url.search = new URLSearchParams({ q: name, limit: "1", lang: "de" }).toString();
  const f = (await getJson(url, { headers: { "User-Agent": "digitaler-organizer" } }, [6000])).features?.[0];
  if (!f) return null;
  const [lon, lat] = f.geometry.coordinates as [number, number];
  return { name: String(f.properties.name ?? name), lat: Number(lat), lon: Number(lon) };
}
