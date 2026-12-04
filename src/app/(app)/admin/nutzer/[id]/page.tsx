import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { effectivePermissions, ROLE_LABELS } from "@/lib/permissions";
import { Badge, Button, PageHeader } from "@/components/ui";
import { resetPermissions } from "../actions";
import { PermissionsForm } from "./permissions-form";

export const metadata = { title: "Rechte" };

export default async function UserPermissionsPage({ params, searchParams }: PageProps<"/admin/nutzer/[id]">) {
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
        <ArrowLeft className="size-4" /> Nutzerverwaltung
      </Link>
      <PageHeader
        title={`Rechte von ${u.name}`}
        description={
          isAdmin
            ? "Administratoren haben immer alle Rechte. Für weniger Rechte zuerst die Rolle ändern."
            : u.customPermissions
              ? "Eigene Einstellung. Abweichend von den Standardrechten der Rolle."
              : "Aktuell gelten die Standardrechte der Rolle. Änderungen werden als eigene Einstellung gespeichert."
        }
        action={
          <div className="flex items-center gap-2">
            <Badge tone={isAdmin ? "accent" : u.role === "guest" ? "warning" : "neutral"}>
              {ROLE_LABELS[u.role] ?? u.role}
            </Badge>
            {!locked && u.customPermissions && (
              <form action={resetPermissions.bind(null, u.id)}>
                <Button variant="secondary" size="sm">
                  <RotateCcw className="size-4" /> Standard der Rolle
                </Button>
              </form>
            )}
          </div>
        }
      />
      <PermissionsForm
        key={`${u.role}-${u.customPermissions}-${u.permissions.join()}`}
        userId={u.id}
        initial={[...effectivePermissions(u)]}
        disabled={locked}
        saved={saved}
      />
      <p className="mt-4 text-xs text-muted">
        Öffentliche Termine sieht jeder, auch ohne Anmeldung. „Alle verwalten“ erlaubt, Einträge anderer Nutzer zu
        sehen, zu ändern und zu löschen. Konten und Rechte verwalten können nur Administratoren.
      </p>
    </div>
  );
}
