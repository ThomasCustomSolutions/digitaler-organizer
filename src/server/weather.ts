import "server-only";

/** Wetter von Open-Meteo (kostenlos, ohne API-Key). */
export type DayForecast = { date: string; code: number; min: number; max: number; rain: number | null };
export type Weather = { temp: number; code: number; days: DayForecast[] };

const TTL = 30 * 60 * 1000;
const cache = new Map<string, { at: number; data: Weather }>();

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

/** Nach einem Fehler 5 Minuten nicht erneut versuchen (sonst wartet jede Seite bis zu 14 s), gleichzeitige Abrufe teilen sich eine Anfrage. */
const RETRY_MS = 5 * 60 * 1000;
const failedAt = new Map<string, number>();
const inflight = new Map<string, Promise<Weather | null>>();

export function getWeather(lat: number, lon: number): Promise<Weather | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return Promise.resolve(hit.data);
  if (Date.now() - (failedAt.get(key) ?? 0) < RETRY_MS) return Promise.resolve(hit?.data ?? null);
  let p = inflight.get(key);
  if (!p) {
    p = fetchWeather(key, lat, lon).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

async function fetchWeather(key: string, lat: number, lon: number): Promise<Weather | null> {
  const hit = cache.get(key);
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "temperature_2m,weather_code",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: process.env.TZ || "Europe/Berlin",
    forecast_days: "5",
  }).toString();
  try {
    // Nach dem Aufwachen des Servers (Render Free) ist der erste Abruf oft langsam: einmal neu versuchen
    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch {
      res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    const d = j.daily;
    const data: Weather = {
      temp: Math.round(j.current.temperature_2m),
      code: j.current.weather_code,
      days: (d.time as string[]).map((date, i) => ({
        date,
        code: d.weather_code[i],
        min: Math.round(d.temperature_2m_min[i]),
        max: Math.round(d.temperature_2m_max[i]),
        rain: d.precipitation_probability_max?.[i] ?? null,
      })),
    };
    cache.set(key, { at: Date.now(), data });
    return data;
  } catch (e) {
    failedAt.set(key, Date.now());
    console.warn("[wetter] Open-Meteo nicht erreichbar:", (e as Error).message);
    return hit?.data ?? null;
  }
}

/** Ortsname in Koordinaten umwandeln (Open-Meteo Geocoding). */
export async function findPlace(name: string) {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({ name, count: "1", language: "de", format: "json" }).toString();
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const r = (await res.json()).results?.[0];
  return r ? { name: String(r.name), lat: Number(r.latitude), lon: Number(r.longitude) } : null;
}
