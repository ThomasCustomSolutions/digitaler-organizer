import "server-only";
import { NEWS_TOPICS, type NewsTopic } from "@/lib/news";

export type NewsItem = {
  title: string;
  link: string;
  summary: string;
  date: Date | null;
  topic: string;
  source: string;
};

const TTL = 15 * 60 * 1000; // 15 Minuten
const cache = new Map<string, { at: number; items: NewsItem[] }>();

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
  euro: "€",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  laquo: "«",
  raquo: "»",
  bdquo: "„",
  ldquo: "“",
  rdquo: "”",
  sbquo: "‚",
  lsquo: "‘",
  rsquo: "’",
};

function clean(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return entities[e] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

const tag = (xml: string, name: string) =>
  xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "";

/** Einfacher RSS-2.0-Leser: Titel, Link, Kurztext, Datum. */
function parseRss(xml: string, topic: string, source: string): NewsItem[] {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].slice(0, 20).flatMap(([item]) => {
    const link = clean(tag(item, "link"));
    const title = clean(tag(item, "title"));
    if (!title || !/^https:\/\//.test(link)) return [];
    const summary = clean(tag(item, "description")).slice(0, 220);
    const d = new Date(clean(tag(item, "pubDate")));
    return [{ title, link, summary, date: isNaN(d.getTime()) ? null : d, topic, source }];
  });
}

/** Nach einem Fehler 5 Minuten nicht erneut versuchen, gleichzeitige Abrufe teilen sich eine Anfrage. */
const RETRY_MS = 5 * 60 * 1000;
const failedAt = new Map<string, number>();
const inflight = new Map<string, Promise<NewsItem[]>>();

function loadTopic(key: NewsTopic): Promise<NewsItem[]> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return Promise.resolve(hit.items);
  if (Date.now() - (failedAt.get(key) ?? 0) < RETRY_MS) return Promise.resolve(hit?.items ?? []);
  let p = inflight.get(key);
  if (!p) {
    p = fetchTopic(key).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

async function fetchTopic(key: NewsTopic): Promise<NewsItem[]> {
  const t = NEWS_TOPICS.find((x) => x.key === key)!;
  const hit = cache.get(key);
  try {
    const res = await fetch(t.url, { signal: AbortSignal.timeout(5000), headers: { "User-Agent": "Organizer-App" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const items = parseRss(await res.text(), t.label, t.source);
    cache.set(key, { at: Date.now(), items });
    return items;
  } catch (e) {
    failedAt.set(key, Date.now());
    console.warn(`[news] ${t.url} nicht erreichbar:`, (e as Error).message);
    return hit?.items ?? []; // lieber alte Meldungen als gar keine
  }
}

/** Neueste Meldungen aus den gewählten Themen, ohne doppelte Links. */
export async function latestNews(topics: NewsTopic[], limit = 8) {
  const lists = await Promise.all(topics.map(loadTopic));
  const seen = new Set<string>();
  return lists
    .flat()
    .sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0))
    .filter((i) => !seen.has(i.link) && seen.add(i.link))
    .slice(0, limit);
}
