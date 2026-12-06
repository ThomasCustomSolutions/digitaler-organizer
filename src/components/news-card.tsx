import { getT } from "@/server/i18n";

import Link from "next/link";
import { Newspaper } from "lucide-react";
import { db } from "@/lib/db";
import { isNewsTopic } from "@/lib/news";
import { latestNews } from "@/server/news";
import { Card, CardHeader, EmptyState } from "@/components/ui";

/** Aktuelle Meldungen zu den Themen, die der Nutzer in den Einstellungen gewählt hat. */
export async function NewsCard({ userId, limit = 8 }: { userId: string; limit?: number }) {
  const tr = await getT();
  const u = await db.user.findUnique({ where: { id: userId }, select: { newsTopics: true } });
  const topics = (u?.newsTopics ?? []).filter(isNewsTopic);
  if (topics.length === 0) return null;
  const items = await latestNews(topics, limit);
  return (
    <Card className="h-full overflow-hidden">
      <CardHeader
        title={tr("Nachrichten")}
        icon={<Newspaper className="size-4 text-accent" />}
        action={
          <Link href="/einstellungen?bereich=uebersicht" className="text-sm text-accent hover:underline">
            {tr("Themen wählen")}</Link>
        }
      />
      {items.length === 0 ? (
        <EmptyState title={tr("Gerade keine Meldungen erreichbar")} text={tr("Die Quellen antworten nicht. Später erneut versuchen.")} />
      ) : (
        <ul className="grid divide-y divide-border @2xl:grid-cols-2 @2xl:divide-y-0">
          {items.map((n) => (
            <li key={n.link} className="@2xl:border-b @2xl:border-border @2xl:odd:border-r">
              <a href={n.link} target="_blank" rel="noopener noreferrer" className="block px-4 py-3 hover:bg-surface-2">
                <p className="font-medium">{n.title}</p>
                {n.summary && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{n.summary}</p>}
                <p className="mt-1 text-xs text-muted">
                  {n.topic} · {n.source}
                  {n.date && ` · ${tr.fromNow(n.date)}`}
                </p>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export async function NewsCardSkeleton() {
  const tr = await getT();
  return (
    <Card className="h-full overflow-hidden">
      <CardHeader title={tr("Nachrichten")} icon={<Newspaper className="size-4 text-accent" />} />
      <p className="px-4 py-6 text-sm text-muted">{tr("Meldungen werden geladen …")}</p>
    </Card>
  );
}
