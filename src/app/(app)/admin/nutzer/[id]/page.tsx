import { getT } from "@/server/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { effectivePermissions, ROLE_LABELS } from "@/lib/permissions";
import { Badge, Button, Card, CardHeader, PageHeader } from "@/components/ui";
import { ProfileForm } from "@/app/(app)/einstellungen/forms";
import { privateOf, profileValues } from "@/server/profile";
import { resetPermissions, updateUserProfile } from "../actions";
import { PermissionsForm } from "./permissions-form";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Profil und Rechte") };
}

export default async function UserPermissionsPage({ params, searchParams }: PageProps<"/admin/nutzer/[id]">) {
  const tr = await getT();
  const me = await requireAdmin();
  const { id } = await params;
  const saved = (await searchParams).gespeichert !== undefined;
  const u = await db.user.findUnique({ where: { id } });
  if (!u) notFound();

  const isAdmin = u.role === "admin";
  const locked = isAdmin || u.id === me.id;

  return (
    <div className="max-w-4xl">
      <Link href="/admin/nutzer" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" /> {tr("Nutzerverwaltung")}</Link>
      <PageHeader
        title={u.name}
        description={
          isAdmin
            ? tr("Administratoren haben immer alle Rechte. Für weniger Rechte zuerst die Rolle ändern.")
            : u.customPermissions
              ? tr("Eigene Einstellung. Abweichend von den Standardrechten der Rolle.")
              : tr("Aktuell gelten die Standardrechte der Rolle. Änderungen werden als eigene Einstellung gespeichert.")
        }
        action={
          <div className="flex items-center gap-2">
            <Badge tone={isAdmin ? "accent" : u.role === "guest" ? "warning" : "neutral"}>
              {tr(ROLE_LABELS[u.role] ?? u.role)}
            </Badge>
            {!locked && u.customPermissions && (
              <form action={resetPermissions.bind(null, u.id)}>
                <Button variant="secondary" size="sm">
                  <RotateCcw className="size-4" /> {tr("Standard der Rolle")}</Button>
              </form>
            )}
          </div>
        }
      />
      <Card className="mb-5">
        <CardHeader title={tr("Profil")} />
        <div className="p-4">
          <ProfileForm
            values={profileValues(u)}
            privateFields={privateOf(u)}
            needsReview={u.nameNeedsReview}
            action={updateUserProfile.bind(null, u.id)}
          />
        </div>
      </Card>
      <h2 className="mb-3 font-semibold">{tr("Rechte")}</h2>
      <PermissionsForm
        key={`${u.role}-${u.customPermissions}-${u.permissions.join()}`}
        userId={u.id}
        initial={[...effectivePermissions(u)]}
        disabled={locked}
        saved={saved}
      />
      <p className="mt-4 text-xs text-muted">
        {tr("Öffentliche Termine sieht jeder, auch ohne Anmeldung. „Alle verwalten“ erlaubt, Einträge anderer Nutzer zu sehen, zu ändern und zu löschen. Konten und Rechte verwalten können nur Administratoren.")}{" "}
        {tr("API-Zugriff haben standardmäßig nur Administratoren. Er gilt je Bereich und nur zusammen mit den Datenrechten oben: Wer Kontakte nicht sehen darf, bekommt sie auch über die API nicht.")}</p>
    </div>
  );
}
