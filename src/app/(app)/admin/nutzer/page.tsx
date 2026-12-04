import { Ban, ShieldCheck, ShieldOff, Trash2, UserCheck } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { Avatar } from "@/components/user-menu";
import { fmt } from "@/lib/format";
import { removeUser, setRole, toggleBan } from "./actions";
import { CreateUserForm, ResetPasswordForm } from "./forms";

export const metadata = { title: "Nutzerverwaltung" };

export default async function UsersPage() {
  const me = await requireAdmin();
  const users = await db.user.findMany({ orderBy: { createdAt: "asc" } });

  return (
    <>
      <PageHeader
        title="Nutzerverwaltung"
        description="Konten anlegen, Rollen vergeben und Zugänge sperren. Nur für Administratoren."
      />
      <div className="mb-5">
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
                    {u.role === "admin" ? <Badge tone="accent">Administrator</Badge> : <Badge>Nutzer</Badge>}
                    {u.banned && <Badge tone="danger">Gesperrt</Badge>}
                    {self && <Badge tone="success">Du</Badge>}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {u.email} · seit {fmt(u.createdAt, "d.M.yyyy")}
                  </p>
                </div>
                {!self && (
                  <div className="flex flex-wrap items-center gap-1">
                    <ResetPasswordForm userId={u.id} />
                    <form action={setRole.bind(null, u.id, u.role === "admin" ? "user" : "admin")}>
                      <Button variant="ghost" size="sm" title={u.role === "admin" ? "Admin-Rechte entziehen" : "Zum Admin machen"}>
                        {u.role === "admin" ? <ShieldOff className="size-4" /> : <ShieldCheck className="size-4" />}
                      </Button>
                    </form>
                    <form action={toggleBan.bind(null, u.id, u.banned)}>
                      <Button variant="ghost" size="sm" title={u.banned ? "Entsperren" : "Sperren"}>
                        {u.banned ? <UserCheck className="size-4" /> : <Ban className="size-4" />}
                      </Button>
                    </form>
                    <form action={removeUser.bind(null, u.id)}>
                      <ConfirmButton confirm="Diesen Nutzer mit allen seinen Einträgen endgültig löschen?" variant="ghost" size="sm" title="Löschen (inkl. aller Einträge)" className="text-danger">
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
      <p className="mt-4 text-xs text-muted">
        Rechte: Administratoren verwalten Konten. Termine, Kontakte, Aufgabenlisten und Dokumente sind privat und
        werden vom jeweiligen Eigentümer gezielt zum Lesen oder Bearbeiten freigegeben.
      </p>
    </>
  );
}
