import { getT } from "@/server/i18n";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { notFound } from "next/navigation";
import { Cake, Mail, MapPin, Pencil, Phone, Smartphone, Star, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { canSee, canShare, permissionOf } from "@/server/access";
import { listOtherUsers } from "@/server/users";
import { Badge, buttonClass, Card, PageHeader } from "@/components/ui";
import { ShareDialog } from "@/components/share-dialog";
import { Avatar } from "@/components/user-menu";
import { toDateInput } from "@/lib/format";
import { ContactForm } from "../contact-form";
import { LinkedEvents } from "@/components/linked-events";
import { deleteContact, updateContact } from "../actions";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Kontakt") };
}

export default async function ContactPage({ params, searchParams }: PageProps<"/kontakte/[id]">) {
  const tr = await getT();
  const user = await requirePermission("kontakte.sehen");
  const { id } = await params;
  const { bearbeiten } = await searchParams;

  const c = await db.contact.findFirst({
    where: { id, ...canSee(user, "kontakte") },
    include: { shares: true, owner: { select: { name: true } } },
  });
  if (!c) notFound();

  const permission = permissionOf(c, user, "kontakte");
  const share = canShare(c, user, "kontakte");
  const name = [c.firstName, c.lastName].filter(Boolean).join(" ");

  if (bearbeiten !== undefined && permission !== "read") {
    return (
      <div className="max-w-2xl">
        <PageHeader title={tr("Kontakt bearbeiten")} />
        <ContactForm
          action={updateContact.bind(null, c.id)}
          cancelHref={`/kontakte/${c.id}`}
          values={{
            firstName: c.firstName,
            lastName: c.lastName,
            company: c.company ?? "",
            email: c.email ?? "",
            phone: c.phone ?? "",
            mobile: c.mobile ?? "",
            street: c.street ?? "",
            postalCode: c.postalCode ?? "",
            city: c.city ?? "",
            birthday: toDateInput(c.birthday),
            notes: c.notes ?? "",
            favorite: c.favorite,
          }}
        />
      </div>
    );
  }

  const address = [c.street, [c.postalCode, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const rows = [
    c.email && { icon: Mail, label: tr("E-Mail"), value: c.email, href: `mailto:${c.email}` },
    c.mobile && { icon: Smartphone, label: tr("Mobil"), value: c.mobile, href: `tel:${c.mobile}` },
    c.phone && { icon: Phone, label: tr("Telefon"), value: c.phone, href: `tel:${c.phone}` },
    address && {
      icon: MapPin,
      label: tr("Adresse"),
      value: address,
      href: `https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`,
    },
    c.birthday && { icon: Cake, label: tr("Geburtstag"), value: tr.fmt(c.birthday, "d. MMMM yyyy"), href: undefined },
  ].filter(Boolean) as { icon: typeof Mail; label: string; value: string; href?: string }[];

  const otherUsers = share ? await listOtherUsers(c.ownerId) : [];

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={tr("Kontakt")}
        action={
          <div className="flex gap-2">
            {share && (
              <ShareDialog type="contact" id={c.id} path={`/kontakte/${c.id}`} users={otherUsers} shares={c.shares} />
            )}
            {permission !== "read" && (
              <Link href={`/kontakte/${c.id}?bearbeiten`} className={buttonClass("secondary", "sm")}>
                <Pencil className="size-4" /> {tr("Bearbeiten")}</Link>
            )}
            {permission === "owner" && (
              <form action={deleteContact.bind(null, c.id)}>
                <ConfirmButton confirm={tr("Diesen Kontakt löschen?")} variant="danger" size="sm" aria-label={tr("Kontakt löschen")}>
                  <Trash2 className="size-4" />
                </ConfirmButton>
              </form>
            )}
          </div>
        }
      />
      <Card className="p-5">
        <div className="mb-5 flex items-center gap-4">
          <Avatar name={name} className="size-14 text-lg" />
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              {name}
              {c.favorite && <Star className="size-4 fill-warning text-warning" />}
            </h2>
            {c.company && <p className="text-muted">{c.company}</p>}
            {c.ownerId !== user.id && (
              <Badge className="mt-1">
                {tr("von {name}", { name: c.owner.name })} · {permission === "read" ? tr("nur lesen") : tr("kann bearbeiten")}
              </Badge>
            )}
          </div>
        </div>
        <dl className="flex flex-col gap-3">
          {rows.map(({ icon: Icon, label, value, href }) => (
            <div key={label} className="flex items-start gap-3">
              <Icon className="mt-0.5 size-4 shrink-0 text-muted" />
              <div className="min-w-0">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="break-words">
                  {href ? (
                    <a href={href} className="text-accent hover:underline" target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                      {value}
                    </a>
                  ) : (
                    value
                  )}
                </dd>
              </div>
            </div>
          ))}
          {rows.length === 0 && <p className="text-sm text-muted">{tr("Keine weiteren Angaben.")}</p>}
        </dl>
        {c.notes && (
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-1 text-xs text-muted">{tr("Notizen")}</p>
            <p className="whitespace-pre-wrap">{c.notes}</p>
          </div>
        )}
      </Card>
      <div className="mt-5">
        <LinkedEvents user={user} link={{ contacts: { some: { id: c.id } } }} newHref={`/kalender/neu?kontakt=${c.id}`} />
      </div>
    </div>
  );
}
