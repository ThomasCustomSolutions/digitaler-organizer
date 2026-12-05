import { getT } from "@/server/i18n";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Anmelden") };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  await connection(); // immer zur Laufzeit prüfen, nie beim Build
  if ((await db.user.count()) === 0) redirect("/setup");
  if (await getSession()) redirect("/");
  const { reset } = await searchParams;
  return <LoginForm resetDone={reset === "1"} />;
}
