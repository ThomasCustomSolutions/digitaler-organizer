import Link from "next/link";
import { Card } from "@/components/ui";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Neues Passwort" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/passwort-neu">) {
  const { token, error } = await searchParams;
  if (typeof token !== "string" || error) {
    return (
      <Card className="p-6">
        <h1 className="mb-2 text-xl font-semibold">Link ungültig</h1>
        <p className="mb-5 text-sm text-muted">Der Link ist abgelaufen oder wurde schon benutzt.</p>
        <Link href="/passwort-vergessen" className="text-sm text-accent hover:underline">
          Neuen Link anfordern
        </Link>
      </Card>
    );
  }
  return <ResetForm token={token} />;
}
