import { redirect } from "next/navigation";
import { getActor } from "@/lib/session";
import { Card } from "@/components/ui";
import { ForcedPasswordForm } from "./form";

export const metadata = { title: "Neues Passwort wählen" };

/** Nach einem Einmal-Passwort vom Admin: eigenes Passwort festlegen, bevor es weitergeht. */
export default async function ForcedPasswordPage() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (!actor.mustChangePassword) redirect("/");
  return (
    <Card className="p-6">
      <h1 className="mb-1 text-xl font-semibold">Eigenes Passwort wählen</h1>
      <p className="mb-5 text-sm text-muted">
        Hallo {actor.name.split(" ")[0]}, du hast dich mit einem Einmal-Passwort angemeldet. Lege jetzt ein eigenes
        Passwort fest. Das Einmal-Passwort gilt danach nicht mehr.
      </p>
      <ForcedPasswordForm />
    </Card>
  );
}
