import { getT } from "@/server/i18n";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { SetupForm } from "./setup-form";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Ersteinrichtung") };
}

export default async function SetupPage() {
  await connection(); // immer zur Laufzeit prüfen, nie beim Build
  if ((await db.user.count()) > 0) redirect("/login");
  return <SetupForm />;
}
