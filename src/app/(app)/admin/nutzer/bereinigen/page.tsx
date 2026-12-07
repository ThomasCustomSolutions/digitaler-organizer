import { getT } from "@/server/i18n";
import Link from "next/link";
import { CheckCircle2, Download, Eye, ShieldAlert, Trash2 } from "lucide-react";
import { DetailShell } from "@/components/detail-shell";
import { ConfirmButton } from "@/components/confirm-button";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { Badge, Button, buttonClass, Card, PageHeader } from "@/components/ui";
import { collectPurge, previewSections } from "@/server/purge";
import { purgeUsers } from "../actions";
import { SectionToggle } from "./section-toggle";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Konten bereinigen") };
}

const list = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v : v ? [v] : []).flatMap((s) => s.split(",")).filter(Boolean).slice(0, 50);

export default async function PurgePage({ searchParams }: PageProps<"/admin/nutzer/bereinigen">) {
  const tr = await getT();
  const me = await requireAdmin();
  const sp = await searchParams;
  const ids = [...list(sp.ids), ...list(sp.id)].filter((id) => id !== me.id);
  const done = typeof sp.fertig === "string" ? sp.fertig.split("-").map(Number) : null;

  const header = (
    <PageHeader
      title={tr("Konten bereinigen")}
      description={tr("Konten samt ihren Einträgen und Spuren entfernen, z. B. Testkonten vor einer Vorstellung. Erst Vorschau, dann löschen.")}
    />
  );

  if (!ids.length) {
    const users = await db.user.findMany({
      where: { id: { not: me.id }, isOwner: false },
      select: { id: true, name: true, username: true, role: true },
      orderBy: { name: "asc" },
    });
    return (
      <DetailShell backHref="/admin/nutzer" backLabel={tr("Nutzerverwaltung")} className="max-w-3xl">
        {header}
        {done && (
          <Card className="mb-5 flex items-start gap-3 border-success p-4">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
            <p className="text-sm">
              {tr("Erledigt: {a} Konten, {e} Einträge und {l} Protokolleinträge entfernt.", { a: done[0] ?? 0, e: done[1] ?? 0, l: done[2] ?? 0 })}
            </p>
          </Card>
        )}
        <form method="get">
          <Card className="divide-y divide-border">
            <p className="px-4 py-3 text-sm text-muted">{tr("Welche Konten sollen bereinigt werden? Es wird noch nichts gelöscht.")}</p>
            {users.map((u) => (
              <label key={u.id} className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-surface-2">
                <input type="checkbox" name="id" value={u.id} className="size-4" />
                <span className="font-medium">{u.name}</span>
                <span className="text-sm text-muted">{u.username}</span>
                <Badge className="ml-auto">{tr(ROLE_LABELS[u.role] ?? u.role)}</Badge>
              </label>
            ))}
            {!users.length && <p className="px-4 py-3 text-sm text-muted">{tr("Keine anderen Konten vorhanden.")}</p>}
          </Card>
          <Button className="mt-4" disabled={!users.length}>
            <Eye className="size-4" /> {tr("Vorschau anzeigen")}
          </Button>
        </form>
      </DetailShell>
    );
  }

  const data = await collectPurge(ids, me.id);
  const sections = previewSections(data, tr, tr.fmt);
  const total = sections.reduce((s, x) => s + x.items.length, 0);
  const backupHref = `/api/admin/bereinigung?ids=${data.users.map((u) => u.id).join(",")}`;

  return (
    <DetailShell backHref="/admin/nutzer/bereinigen" backLabel={tr("Andere Konten wählen")} className="max-w-4xl">
      {header}
      {sp.fehler === "sicherung" && (
        <Card className="mb-5 border-danger p-4 text-sm text-danger">{tr("Bitte zuerst die Sicherung herunterladen und das bestätigen.")}</Card>
      )}
      <form action={purgeUsers}>
        <h2 className="mb-2 font-semibold">{tr("Konten")}</h2>
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          {data.purgeUsers.map((u) => (
            <Card key={u.id} className="p-4">
              <input type="hidden" name="id" value={u.id} />
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {u.name}
                <span className="text-sm font-normal text-muted">{u.username}</span>
                <Badge>{tr(ROLE_LABELS[u.role] ?? u.role)}</Badge>
              </p>
              <p className="mt-1 text-xs text-muted">
                {[
                  tr("seit {date}", { date: tr.fmt(u.createdAt, "d.M.yyyy") }),
                  tr("{n} Sitzungen", { n: u.counts.sessions }),
                  tr("{n} Freigaben", { n: u.counts.shares }),
                  tr("{n} Zuweisungen", { n: u.counts.assignments }),
                  tr("{n} Ordner", { n: u.counts.folders }),
                  tr("{n} API-Schlüssel", { n: u.counts.apiKeys }),
                  tr("{n} Push-Geräte", { n: u.counts.push }),
                  tr("{n} gespeicherte Filter", { n: u.counts.savedFilters }),
                  tr("{n} gespeicherte Auswertungen", { n: u.counts.savedReports }),
                ].join(" · ")}
              </p>
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" name="account" value={u.id} defaultChecked className="size-4" />
                {tr("Konto selbst löschen (mit Sitzungen, Freigaben, Zuweisungen, Ordnern, API-Schlüsseln, Filtern)")}
              </label>
            </Card>
          ))}
        </div>

        {sections.map((s) => (
          <details key={s.id} open={s.items.length > 0 && s.items.length <= 25} className="mb-4" data-section={s.id}>
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-semibold">
              {s.title}
              <Badge tone={s.items.length ? "accent" : "neutral"}>{s.items.length}</Badge>
              {s.items.length > 1 && <SectionToggle section={s.id} />}
            </summary>
            <p className="mb-2 mt-1 text-xs text-muted">{s.note}</p>
            {s.items.length > 0 ? (
              <Card className="divide-y divide-border">
                {s.items.map((it) => (
                  <label key={it.key} className="flex cursor-pointer items-start gap-3 px-4 py-2 hover:bg-surface-2">
                    <input type="checkbox" name="del" value={it.key} defaultChecked={it.checked} className="mt-1 size-4 shrink-0" />
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-medium">{it.label || "–"}</span>
                      {it.detail && <span className="block break-words text-xs text-muted">{it.detail}</span>}
                    </span>
                  </label>
                ))}
              </Card>
            ) : (
              <p className="text-sm text-muted">{tr("Nichts gefunden.")}</p>
            )}
          </details>
        ))}

        <Card className="mt-6 border-warning p-4">
          <p className="flex items-center gap-2 font-medium">
            <ShieldAlert className="size-4 text-warning" /> {tr("Vor dem Löschen sichern")}
          </p>
          <p className="mb-3 mt-1 text-sm text-muted">
            {tr("Die Sicherung enthält alle oben gefundenen Daten samt Dateien als JSON-Datei. Gelöschtes lässt sich in der App nicht wiederherstellen.")}
          </p>
          <a href={backupHref} className={buttonClass("secondary")} download>
            <Download className="size-4" /> {tr("Sicherung herunterladen")}
          </a>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" name="backup" required className="size-4" />
            {tr("Ich habe die Sicherung heruntergeladen.")}
          </label>
        </Card>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ConfirmButton
            confirm={tr("Angehakte Einträge und gewählte Konten jetzt endgültig löschen?")}
            variant="danger"
          >
            <Trash2 className="size-4" /> {tr("Angehakte Einträge löschen")}
          </ConfirmButton>
          <Link href="/admin/nutzer" className={buttonClass("ghost")}>
            {tr("Abbrechen")}
          </Link>
          <span className="text-xs text-muted">{tr("{n} Einträge gefunden", { n: total })}</span>
        </div>
      </form>
    </DetailShell>
  );
}
