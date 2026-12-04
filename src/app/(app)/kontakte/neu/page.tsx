import { requirePermission } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { ContactForm } from "../contact-form";
import { createContact } from "../actions";

export const metadata = { title: "Neuer Kontakt" };

export default async function NewContactPage() {
  await requirePermission("kontakte.anlegen");
  return (
    <div className="max-w-2xl">
      <PageHeader title="Neuer Kontakt" />
      <ContactForm action={createContact} cancelHref="/kontakte" />
    </div>
  );
}
