/** Nachrichtenthemen aus offenen RSS-Feeds öffentlich-rechtlicher Quellen (ohne API-Key). */
export const NEWS_TOPICS = [
  { key: "top", label: "Top-Meldungen", source: "tagesschau.de", url: "https://www.tagesschau.de/index~rss2.xml" },
  { key: "inland", label: "Inland", source: "tagesschau.de", url: "https://www.tagesschau.de/inland/index~rss2.xml" },
  { key: "ausland", label: "Ausland", source: "tagesschau.de", url: "https://www.tagesschau.de/ausland/index~rss2.xml" },
  { key: "wirtschaft", label: "Wirtschaft", source: "tagesschau.de", url: "https://www.tagesschau.de/wirtschaft/index~rss2.xml" },
  { key: "technologie", label: "Technologie", source: "tagesschau.de", url: "https://www.tagesschau.de/wirtschaft/technologie/index~rss2.xml" },
  { key: "wissen", label: "Wissen", source: "tagesschau.de", url: "https://www.tagesschau.de/wissen/index~rss2.xml" },
  { key: "dlf", label: "Deutschlandfunk Nachrichten", source: "deutschlandfunk.de", url: "https://www.deutschlandfunk.de/nachrichten-100.rss" },
] as const;

export type NewsTopic = (typeof NEWS_TOPICS)[number]["key"];

export const isNewsTopic = (v: string): v is NewsTopic => NEWS_TOPICS.some((t) => t.key === v);
