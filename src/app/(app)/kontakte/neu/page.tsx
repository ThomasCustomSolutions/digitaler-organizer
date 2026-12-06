import { getT } from "@/server/i18n";
import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { DetailShell } from "@/components/detail-shell";
import { ContactForm } from "../contact-form";
import { createContact } from "../actions";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Neuer Kontakt") };
}

export default async function NewContactPage() {
  const tr = await getT();
  await requirePermission("kontakte.anlegen");
  return (
    <DetailShell backHref="/kontakte" className="max-w-2xl">
      <PageHeader title={tr("Neuer Kontakt")} />
      <ContactForm action={createContact} cancelHref="/kontakte" />
    </DetailShell>
  );
}
