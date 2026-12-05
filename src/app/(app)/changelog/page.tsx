import { getT } from "@/server/i18n";
import { requireUser } from "@/lib/session";
import { APP_VERSION, changelog, pick } from "@/lib/changelog";
import { MarkChangelogSeen, NewSinceBadge } from "@/components/changelog-seen";
import { Badge, Card, PageHeader } from "@/components/ui";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Changelog") };
}

export default async function ChangelogPage() {
  const tr = await getT();
  await requireUser();

  return (
    <>
      <PageHeader
        title={tr("Changelog")}
        description={tr("Was sich in jeder Version geändert hat. Aktuell: Version {v}", { v: APP_VERSION })}
      />
      <ol className="relative space-y-4">
        {changelog.map((v) => (
          <li key={v.version}>
            <Card className="p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Badge tone={v.version === APP_VERSION ? "accent" : "neutral"}>{v.version}</Badge>
                <h2 className="text-base font-semibold">{pick(v.title, tr.locale)}</h2>
                <NewSinceBadge version={v.version} />
                <time dateTime={v.date} className="ml-auto text-sm text-muted">
                  {tr.fmt(new Date(v.date + "T12:00:00"), "d. MMMM yyyy")}
                </time>
              </div>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {v.items.map((it, i) => (
                  <li key={i}>{pick(it, tr.locale)}</li>
                ))}
              </ul>
            </Card>
          </li>
        ))}
      </ol>
      <MarkChangelogSeen current={APP_VERSION} />
    </>
  );
}
