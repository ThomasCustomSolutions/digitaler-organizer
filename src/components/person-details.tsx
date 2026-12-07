import { Briefcase, Building2, Cake, Lock, Mail, MapPin, Phone, Smartphone } from "lucide-react";
import type { Tr } from "@/lib/i18n";

/** Felder einer Person, wie sie Kontakte und Team-Profile gemeinsam haben (nur sichtbare gesetzt) */
export type PersonView = {
  company?: string | null;
  position?: string | null;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  street?: string | null;
  postalCode?: string | null;
  city?: string | null;
  birthday?: Date | null;
};

/** Zeilen mit Symbol, Beschriftung und Link (Mail, Telefon, Karte). Gleiche Darstellung für Kontakte und Team. */
export function PersonDetails({ p, tr, privateKeys, empty }: { p: PersonView; tr: Tr; privateKeys?: Set<string>; empty: string }) {
  const address = [p.street, [p.postalCode, p.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const priv = (...keys: string[]) => keys.some((k) => privateKeys?.has(k));
  const rows = [
    p.company && { key: "company", icon: Building2, label: tr("Firma"), value: p.company, lock: priv("company") },
    p.position && { key: "position", icon: Briefcase, label: tr("Funktion"), value: p.position, lock: priv("position") },
    p.email && { key: "email", icon: Mail, label: tr("E-Mail"), value: p.email, href: `mailto:${p.email}` },
    p.mobile && { key: "mobile", icon: Smartphone, label: tr("Mobil"), value: p.mobile, href: `tel:${p.mobile}`, lock: priv("mobile") },
    p.phone && { key: "phone", icon: Phone, label: tr("Telefon"), value: p.phone, href: `tel:${p.phone}`, lock: priv("phone") },
    address && {
      key: "address",
      icon: MapPin,
      label: tr("Adresse"),
      value: address,
      href: `https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`,
      lock: priv("street", "postalCode", "city"),
    },
    p.birthday && { key: "birthday", icon: Cake, label: tr("Geburtstag"), value: tr.fmt(p.birthday, "d. MMMM yyyy"), lock: priv("birthday") },
  ].filter(Boolean) as { key: string; icon: typeof Mail; label: string; value: string; href?: string; lock?: boolean }[];

  return (
    <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
      {rows.map(({ key, icon: Icon, label, value, href, lock }) => (
        <div key={key} className="flex items-start gap-3">
          <Icon className="mt-0.5 size-4 shrink-0 text-muted" />
          <div className="min-w-0">
            <dt className="flex items-center gap-1 text-xs text-muted">
              {label}
              {lock && (
                <span className="inline-flex items-center gap-0.5" title={tr("Nur für dich und Admins sichtbar")}>
                  <Lock className="size-3" /> {tr("privat")}
                </span>
              )}
            </dt>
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
      {rows.length === 0 && <p className="text-sm text-muted">{empty}</p>}
    </dl>
  );
}
