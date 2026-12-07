import { getT } from "@/server/i18n";
import Link from "next/link";
import { connection } from "next/server";
import { Card } from "@/components/ui";
import { loginLabel } from "@/lib/login-name";
import { firstNameOf } from "@/lib/person";
import { userForToken } from "@/server/welcome";
import { WelcomeForm } from "./welcome-form";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Willkommen") };
}

/** Einmallink für neue Konten ohne E-Mail: eigenes Passwort festlegen und direkt angemeldet sein. */
export default async function WelcomePage({ searchParams }: PageProps<"/willkommen">) {
  await connection();
  const tr = await getT();
  const { token } = await searchParams;
  const user = typeof token === "string" ? await userForToken(token) : null;
  if (!user || user.banned || typeof token !== "string") {
    return (
      <Card className="p-6">
        <h1 className="mb-2 text-xl font-semibold">{tr("Link ungültig")}</h1>
        <p className="mb-5 text-sm text-muted">
          {tr("Der Einmallink ist abgelaufen oder wurde schon benutzt. Bitte frag bei einem Admin einen neuen an.")}
        </p>
        <Link href="/login" className="text-sm text-accent hover:underline">
          {tr("Zur Anmeldung")}
        </Link>
      </Card>
    );
  }
  return <WelcomeForm token={token} firstName={firstNameOf(user)} loginName={loginLabel(user)} />;
}
