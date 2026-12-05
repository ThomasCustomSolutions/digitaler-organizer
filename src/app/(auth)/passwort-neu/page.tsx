import { getT } from "@/server/i18n";
import Link from "next/link";
import { Card } from "@/components/ui";
import { ResetForm } from "./reset-form";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Neues Passwort") };
}

export default async function ResetPasswordPage({ searchParams }: PageProps<"/passwort-neu">) {
  const tr = await getT();
  const { token, error } = await searchParams;
  if (typeof token !== "string" || error) {
    return (
      <Card className="p-6">
        <h1 className="mb-2 text-xl font-semibold">{tr("Link ungültig")}</h1>
        <p className="mb-5 text-sm text-muted">{tr("Der Link ist abgelaufen oder wurde schon benutzt.")}</p>
        <Link href="/passwort-vergessen" className="text-sm text-accent hover:underline">
          {tr("Neuen Link anfordern")}</Link>
      </Card>
    );
  }
  return <ResetForm token={token} />;
}
