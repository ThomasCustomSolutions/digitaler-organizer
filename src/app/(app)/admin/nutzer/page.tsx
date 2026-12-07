import { getT } from "@/server/i18n";
import Link from "next/link";
import { Ban, Crown, Eraser, KeyRound, Lock, Plus, Sparkles, SlidersHorizontal, Trash2, UserCheck } from "lucide-react";
import { TriggerButton } from "@/components/trigger-button";
import { ConfirmButton } from "@/components/confirm-button";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { Badge, Button, buttonClass, Card, cn, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/user-menu";
import { hasRealEmail } from "@/lib/login-name";
import { dismissPasswordRequest, loadDemoData, toggleBan } from "./actions";
import { CreateUserForm, LoginLinkButton, ResetPasswordForm, RoleSelect, TransferOwnerForm } from "./forms";
import { UserFilter, type UserRow } from "./user-filter";
import { USER_FILTERS, type UserFilterKey } from "@/lib/user-filters";

const INACTIVE_DAYS = 30;

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Nutzerverwaltung") };
}

export default async function UsersPage({ searchParams }: PageProps<"/admin/nutzer">) {
  const tr = await getT();
  const me = await requireAdmin();
  const { demo, q, filter, sortierung, eigentuemer } = await searchParams;
  const users = await db.user.findMany({ orderBy: { createdAt: "asc" } });
  // Das Eigentümer-Konto kann nur es selbst ändern: seine Anfrage sehen andere Admins nicht
  const requests = users.filter((u) => u.passwordRequestedAt && (!u.isOwner || u.id === me.id));
  const owner = users.find((u) => u.isOwner);
  // Zuletzt aktiv = jüngste eigene Sitzung (wird bei Nutzung aufgefrischt) oder letzte An-/Abmeldung.
  // Sitzungen allein reichen nicht: Beim Abmelden werden sie gelöscht. "Anmelden als" durch Admins zählt nicht.
  const sessions = await db.session.groupBy({ by: ["userId"], where: { impersonatedBy: null }, _max: { updatedAt: true } });
  const lastSeen = new Map(users.filter((u) => u.lastSeenAt).map((u) => [u.id, u.lastSeenAt as Date]));
  for (const g of sessions) {
    const t = g._max.updatedAt;
    const known = lastSeen.get(g.userId);
    if (t && (!known || t > known)) lastSeen.set(g.userId, t);
  }
  const inactiveBefore = new Date().getTime() - INACTIVE_DAYS * 24 * 60 * 60 * 1000;
  const admins = users.filter((u) => u.role === "admin").length;

  return (
    <>
      <PageHeader
        title={tr("Nutzerverwaltung")}
        description={`${tr("Konten, Rollen und Rechte verwalten")} · ${users.length} ${users.length === 1 ? tr("Konto") : tr("Konten")}${admins ? ` · ${admins} ${admins === 1 ? tr("Admin") : tr("Admins")}` : ""}`}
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
            {tr("Diese Konten haben keine E-Mail. Schick der Person einen Einmallink, über den sie direkt ein neues Passwort festlegt, oder setze ein Einmal-Passwort und gib es persönlich weiter. Dann muss sie beim nächsten Login ein eigenes wählen.")}</p>
          <ul className="flex flex-col gap-2">
            {requests.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{u.name}</span>
                <span className="text-muted">
                  ({u.username}) · {tr.relativeDay(u.passwordRequestedAt!)} {tr.fmt(u.passwordRequestedAt!, "HH:mm")} {tr("Uhr")}</span>
                <span className="ml-auto flex items-center gap-1">
                  <LoginLinkButton userId={u.id} label />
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
      {eigentuemer === "uebergeben" && (
        <Card className="mb-5 flex items-center gap-2 border-success p-4 text-sm">
          <Crown className="size-4 text-success" />
          {tr("Die Eigentümer-Rolle ist übergeben. Du bist jetzt Admin.")}
        </Card>
      )}
      <div className="scroll-mt-20" id="neuer-nutzer">
        <CreateUserForm />
      </div>

      <UserFilter
        initial={{
          q: typeof q === "string" ? q : "",
          filter: typeof filter === "string" && filter in USER_FILTERS ? (filter as UserFilterKey) : "alle",
          sort: sortierung === "neu" || sortierung === "aktiv" ? sortierung : "name",
        }}
        rows={users.map((u) => {
            const self = u.id === me.id;
            const seen = lastSeen.get(u.id) ?? null;
            const tags: UserFilterKey[] = [u.role === "admin" ? "admin" : u.role === "guest" ? "guest" : "user"];
            if (u.banned) tags.push("gesperrt");
            if (u.customPermissions && u.role !== "admin") tags.push("rechte");
            if (u.passwordRequestedAt || u.mustChangePassword) tags.push("passwort");
            if (u.nameNeedsReview) tags.push("pruefen");
            if (!seen || seen.getTime() < inactiveBefore) tags.push("inaktiv");
            const node = (
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Avatar name={u.name} className="size-10 text-sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {u.name}
                    {u.isOwner ? (
                      <Badge tone="accent" className="gap-1">
                        <Crown className="size-3" /> {tr("Eigentümer")}
                      </Badge>
                    ) : u.role === "admin" ? (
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
                    {tr.fmt(u.createdAt, "d.M.yyyy")} ·{" "}
                    {seen ? tr("zuletzt aktiv {when}", { when: `${tr.relativeDay(seen)}, ${tr.fmt(seen, "HH:mm")}` }) : tr("noch nie angemeldet")}
                  </p>
                </div>
                {self && (
                  <Link href={`/admin/nutzer/${u.id}`} className={buttonClass("ghost", "sm")} title={tr("Profil und Rechte")}>
                    <SlidersHorizontal className="size-4" />
                  </Link>
                )}
                {!self && u.isOwner && (
                  <span
                    className="flex items-center gap-1.5 text-xs text-muted"
                    title={tr("Das Eigentümer-Konto ist geschützt. Nur der Eigentümer selbst kann es ändern.")}
                  >
                    <Lock className="size-4" /> {tr("Geschützt")}
                  </span>
                )}
                {!self && !u.isOwner && (
                  <div className="flex flex-wrap items-center gap-1">
                    {!hasRealEmail(u.email) && <LoginLinkButton userId={u.id} />}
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
                    <Link
                      href={`/admin/nutzer/bereinigen?ids=${u.id}`}
                      className={cn(buttonClass("ghost", "sm"), "text-danger")}
                      title={tr("Löschen (Vorschau mit allen Einträgen und Spuren)")}
                    >
                      <Trash2 className="size-4" />
                    </Link>
                  </div>
                )}
              </div>
            );
            return {
              id: u.id,
              name: u.name,
              text: [u.name, u.username, hasRealEmail(u.email) ? u.email : "", u.company, u.position].filter(Boolean).join(" ").toLowerCase(),
              tags,
              createdAt: u.createdAt.getTime(),
              lastSeen: seen?.getTime() ?? 0,
              node,
            } satisfies UserRow;
        })}
      />
      {me.isOwner && (
        <Card className="mt-6 flex flex-wrap items-center justify-between gap-3 p-4" id="eigentuemer">
          <div className="max-w-xl">
            <p className="flex items-center gap-2 font-medium">
              <Crown className="size-4 text-accent" /> {tr("Du bist Eigentümer")}
            </p>
            <p className="text-sm text-muted">
              {tr("Kein anderer Admin kann dein Konto löschen, sperren, herabstufen, ändern oder dein Passwort zurücksetzen. Versuche landen im Aktivitätsprotokoll. Nur du kannst die Rolle übergeben.")}
            </p>
          </div>
          <TransferOwnerForm
            candidates={users
              .filter((u) => u.id !== me.id && !u.banned)
              .map((u) => ({ id: u.id, name: u.name, admin: u.role === "admin" }))}
          />
        </Card>
      )}
      <Card className={cn(me.isOwner ? "mt-3" : "mt-6", "flex flex-wrap items-center justify-between gap-3 p-4")}>
        <div>
          <p className="font-medium">{tr("Konten bereinigen")}</p>
          <p className="text-sm text-muted">
            {tr("Testkonten samt Einträgen und Spuren entfernen (auch im Aktivitätsprotokoll). Mit Vorschau und Sicherung vor dem Löschen.")}</p>
        </div>
        <Link href="/admin/nutzer/bereinigen" className={buttonClass("secondary")}>
          <Eraser className="size-4" /> {tr("Konten bereinigen")}
        </Link>
      </Card>
      <Card className="mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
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
        {tr("Rechte: Administratoren dürfen alles. Nutzer dürfen alles außer Konten und Rechte verwalten und Einträge anderer löschen. Gäste dürfen zunächst nichts außer öffentliche Termine sehen. Über das Regler-Symbol lassen sich die Einzelrechte jedes Nutzers an- und ausschalten. Einträge sind privat und werden vom Eigentümer gezielt zum Lesen oder Bearbeiten freigegeben.")}{" "}
        {owner
          ? tr("Das Eigentümer-Konto ({name}) ist geschützt: Nur es selbst kann sich ändern oder die Rolle übergeben. Der letzte aktive Admin lässt sich nie entfernen.", { name: owner.name })
          : tr("Der letzte aktive Admin lässt sich nie entfernen.")}</p>
    </>
  );
}
