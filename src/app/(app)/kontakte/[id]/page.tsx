import { getT } from "@/server/i18n";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { notFound } from "next/navigation";
import { Pencil, Star, Trash2 } from "lucide-react";
import { PersonDetails } from "@/components/person-details";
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
import { deleteContact, toggleContactFavorite, updateContact } from "../actions";
import { DetailShell } from "@/components/detail-shell";
import { ContactButtons } from "@/components/contact-buttons";
import { backFrom } from "@/lib/back";
import { favoriteInclude, isFavorite } from "@/server/favorites";

export async function generateMetadata() {
  const tr = await getT();
  return { title: tr("Kontakt") };
}

export default async function ContactPage({ params, searchParams }: PageProps<"/kontakte/[id]">) {
  const tr = await getT();
  const user = await requirePermission("kontakte.sehen");
  const { id } = await params;
  const { bearbeiten, zurueck } = await searchParams;
  const listHref = backFrom(zurueck, "/kontakte");

  const c = await db.contact.findFirst({
    where: { id, ...canSee(user, "kontakte") },
    include: { shares: true, owner: { select: { name: true } }, ...favoriteInclude(user.id) },
  });
  if (!c) notFound();

  const permission = permissionOf(c, user, "kontakte");
  const share = canShare(c, user, "kontakte");
  const name = [c.firstName, c.lastName].filter(Boolean).join(" ");
  // Favoriten sind persönlich: nur die Markierung des angemeldeten Nutzers zählt
  const favorite = isFavorite(c);

  if (bearbeiten !== undefined && permission !== "read") {
    return (
      <DetailShell backHref={`/kontakte/${c.id}`} className="max-w-2xl">
        <PageHeader title={tr("Kontakt bearbeiten")} />
        <ContactForm
          action={updateContact.bind(null, c.id)}
          cancelHref={`/kontakte/${c.id}`}
          values={{
            firstName: c.firstName,
            lastName: c.lastName,
            company: c.company ?? "",
            position: c.position ?? "",
            email: c.email ?? "",
            phone: c.phone ?? "",
            mobile: c.mobile ?? "",
            street: c.street ?? "",
            postalCode: c.postalCode ?? "",
            city: c.city ?? "",
            birthday: toDateInput(c.birthday),
            notes: c.notes ?? "",
            favorite,
          }}
        />
      </DetailShell>
    );
  }

  const otherUsers = share ? await listOtherUsers(c.ownerId) : [];

  return (
    <DetailShell backHref={listHref} className="max-w-2xl">
      <PageHeader
        title={tr("Kontakt")}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ContactButtons email={c.email} phone={c.phone} mobile={c.mobile} both />
            <form action={toggleContactFavorite.bind(null, c.id)}>
              <button className={buttonClass("secondary", "sm")} aria-pressed={favorite} title={favorite ? tr("Nicht mehr Favorit") : tr("Als Favorit markieren")}>
                <Star className={favorite ? "size-4 fill-warning text-warning" : "size-4"} />
                {favorite ? tr("Favorit") : tr("Als Favorit")}
              </button>
            </form>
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
              {favorite && <Star className="size-4 fill-warning text-warning" />}
            </h2>
            {(c.company || c.position) && <p className="text-muted">{[c.position, c.company].filter(Boolean).join(" · ")}</p>}
            {c.ownerId !== user.id && (
              <Badge className="mt-1">
                {tr("von {name}", { name: c.owner.name })} · {permission === "read" ? tr("nur lesen") : tr("kann bearbeiten")}
              </Badge>
            )}
          </div>
        </div>
        <PersonDetails p={{ ...c, company: null, position: null }} tr={tr} empty={tr("Keine weiteren Angaben.")} />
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
    </DetailShell>
  );
}
