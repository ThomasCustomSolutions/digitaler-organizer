import { getT } from "@/server/i18n";
import { notFound } from "next/navigation";
import { Crown, Lock, RotateCcw } from "lucide-react";
import { DetailShell } from "@/components/detail-shell";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { effectivePermissions, ROLE_LABELS } from "@/lib/permissions";
import { Badge, Button, buttonClass, Card, CardHeader, PageHeader } from "@/components/ui";
import { ProfileForm } from "@/app/(app)/einstellungen/forms";
import { privateOf, profileValues } from "@/server/profile";
import { resetPermissions, setUserEmail, updateUserProfile } from "../actions";
import { EmailForm } from "@/app/(app)/einstellungen/forms";
import { hasRealEmail } from "@/lib/login-name";
import Link from "next/link";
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
  const self = u.id === me.id;
  const locked = isAdmin || self;
  // Eigentümer-Konto: nur der Eigentümer selbst ändert es
  const ownerLocked = u.isOwner && u.id !== me.id;

  return (
    <DetailShell backHref="/admin/nutzer" backLabel={tr("Nutzerverwaltung")} className="max-w-4xl">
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
            <Badge tone={isAdmin ? "accent" : u.role === "guest" ? "warning" : "neutral"} className="gap-1">
              {u.isOwner && <Crown className="size-3" />}
              {u.isOwner ? tr("Eigentümer") : tr(ROLE_LABELS[u.role] ?? u.role)}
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
      {ownerLocked ? (
        <Card className="mb-5 flex items-start gap-3 p-4">
          <Lock className="mt-0.5 size-5 shrink-0 text-muted" />
          <p className="text-sm">{tr("Das Eigentümer-Konto ist geschützt. Nur der Eigentümer selbst kann es ändern.")}</p>
        </Card>
      ) : (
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
      )}
      {!ownerLocked && (
        <Card className="mb-5">
          <CardHeader title={tr("E-Mail-Adresse ändern")} />
          <div className="p-4">
            {u.id === me.id ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted">{tr("Deine eigene E-Mail änderst du in den Einstellungen, bestätigt mit deinem Passwort.")}</p>
                <Link href="/einstellungen?bereich=konto#email" className={buttonClass("secondary", "sm")}>
                  {tr("Zu den Einstellungen")}
                </Link>
              </div>
            ) : (
              <EmailForm
                current={hasRealEmail(u.email) ? u.email : ""}
                username={u.username}
                action={setUserEmail.bind(null, u.id)}
                withPassword={false}
              />
            )}
          </div>
        </Card>
      )}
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
    </DetailShell>
  );
}
