import { getT } from "@/server/i18n";
import Link from "next/link";
import { Ban, KeyRound, Plus, Sparkles, SlidersHorizontal, Trash2, UserCheck } from "lucide-react";
import { TriggerButton } from "@/components/trigger-button";
import { ConfirmButton } from "@/components/confirm-button";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { Badge, Button, buttonClass, Card, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/user-menu";
import { hasRealEmail } from "@/lib/login-name";
import { dismissPasswordRequest, loadDemoData, removeUser, toggleBan } from "./actions";
import { CreateUserForm, ResetPasswordForm, RoleSelect } from "./forms";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Nutzerverwaltung") };
}

export default async function UsersPage({ searchParams }: PageProps<"/admin/nutzer">) {
  const tr = await getT();
  const me = await requireAdmin();
  const { demo } = await searchParams;
  const users = await db.user.findMany({ orderBy: { createdAt: "asc" } });
  const requests = users.filter((u) => u.passwordRequestedAt);

  return (
    <>
      <PageHeader
        title={tr("Nutzerverwaltung")}
        description={tr("Konten anlegen, Rollen und Rechte vergeben, Zugänge sperren. Nur für Administratoren.")}
        primary={
          <TriggerButton event="neuer-nutzer">
            <Plus className="size-4" /> {tr("Neuer Nutzer")}
          </TriggerButton>
        }
      />
      {requests.length > 0 && (
        <Card className="mb-5 border-warning p-4">
          <p className="flex items-center gap-2 font-medium">
            <KeyRound className="size-4 text-warning" />
            {requests.length === 1 ? tr("Eine offene Passwort-Anfrage") : tr("{length} offene Passwort-Anfragen", { length: requests.length })}
          </p>
          <p className="mb-3 text-sm text-muted">
            {tr("Diese Konten haben keine E-Mail. Setze ein Einmal-Passwort und gib es der Person persönlich weiter, zum Beispiel am Telefon. Beim nächsten Login muss sie ein eigenes wählen.")}</p>
          <ul className="flex flex-col gap-2">
            {requests.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{u.name}</span>
                <span className="text-muted">
                  ({u.username}) · {tr.relativeDay(u.passwordRequestedAt!)} {tr.fmt(u.passwordRequestedAt!, "HH:mm")} {tr("Uhr")}</span>
                <span className="ml-auto flex items-center gap-1">
                  <ResetPasswordForm userId={u.id} requested />
                  <form action={dismissPasswordRequest.bind(null, u.id)}>
                    <Button variant="ghost" size="sm">
                      {tr("Verwerfen")}</Button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="scroll-mt-20" id="neuer-nutzer">
        <CreateUserForm />
      </div>

      <Card>
        <ul className="divide-y divide-border">
          {users.map((u) => {
            const self = u.id === me.id;
            return (
              <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Avatar name={u.name} className="size-10 text-sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {u.name}
                    {u.role === "admin" ? (
                      <Badge tone="accent">{tr("Administrator")}</Badge>
                    ) : u.role === "guest" ? (
                      <Badge tone="warning">{tr("Gast")}</Badge>
                    ) : (
                      <Badge>{tr("Nutzer")}</Badge>
                    )}
                    {u.customPermissions && u.role !== "admin" && <Badge>{tr("Eigene Rechte")}</Badge>}
                    {u.banned && <Badge tone="danger">{tr("Gesperrt")}</Badge>}
                    {u.passwordRequestedAt && <Badge tone="warning">{tr("Passwort angefragt")}</Badge>}
                    {u.mustChangePassword && <Badge>{tr("Einmal-Passwort aktiv")}</Badge>}
                    {u.nameNeedsReview && <Badge tone="warning">{tr("Name prüfen")}</Badge>}
                    {self && <Badge tone="success">{tr("Du")}</Badge>}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {[u.username, hasRealEmail(u.email) ? u.email : tr("keine E-Mail")].filter(Boolean).join(" · ")} {tr("· seit")}{" "}
                    {tr.fmt(u.createdAt, "d.M.yyyy")}
                  </p>
                </div>
                {!self && (
                  <div className="flex flex-wrap items-center gap-1">
                    <ResetPasswordForm userId={u.id} />
                    <RoleSelect userId={u.id} role={u.role} />
                    <Link href={`/admin/nutzer/${u.id}`} className={buttonClass("ghost", "sm")} title={tr("Profil und Rechte")}>
                      <SlidersHorizontal className="size-4" />
                    </Link>
                    <form action={toggleBan.bind(null, u.id, u.banned)}>
                      <Button variant="ghost" size="sm" title={u.banned ? tr("Entsperren") : tr("Sperren")}>
                        {u.banned ? <UserCheck className="size-4" /> : <Ban className="size-4" />}
                      </Button>
                    </form>
                    <form action={removeUser.bind(null, u.id)}>
                      <ConfirmButton
                        confirm={tr("Diesen Nutzer mit allen seinen Einträgen endgültig löschen?")}
                        variant="ghost"
                        size="sm"
                        title={tr("Löschen (inkl. aller Einträge)")}
                        className="text-danger"
                      >
                        <Trash2 className="size-4" />
                      </ConfirmButton>
                    </form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <Card className="mt-6 flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="font-medium">{tr("Demodaten")}</p>
          <p className="text-sm text-muted">
            {tr("Füllt dein Konto mit Beispielterminen, Aufgabenlisten, Kontakten und Dokumenten. Andere Nutzer werden bei einigen Einträgen beteiligt.")}</p>
          {demo === "ok" && <p className="mt-1 text-sm text-success">{tr("Demodaten eingefügt.")}</p>}
          {demo === "vorhanden" && <p className="mt-1 text-sm text-muted">{tr("Die Demodaten sind schon vorhanden.")}</p>}
        </div>
        <form action={loadDemoData}>
          <ConfirmButton confirm={tr("Beispieldaten in dein Konto einfügen?")} variant="secondary">
            <Sparkles className="size-4" /> {tr("Demodaten einfügen")}</ConfirmButton>
        </form>
      </Card>
      <p className="mt-4 text-xs text-muted">
        {tr("Rechte: Administratoren dürfen alles. Nutzer dürfen alles außer Konten und Rechte verwalten und Einträge anderer löschen. Gäste dürfen zunächst nichts außer öffentliche Termine sehen. Über das Regler-Symbol lassen sich die Einzelrechte jedes Nutzers an- und ausschalten. Einträge sind privat und werden vom Eigentümer gezielt zum Lesen oder Bearbeiten freigegeben.")}</p>
    </>
  );
}
