"use client";

import { Lock } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { Field, Input } from "@/components/ui";
import { DateInput } from "@/components/date-time";
import type { PrivateCapable } from "@/lib/person";

export type PersonValues = {
  firstName: string;
  lastName: string;
  company: string;
  position: string;
  email: string;
  phone: string;
  mobile: string;
  street: string;
  postalCode: string;
  city: string;
  birthday: string;
};

/**
 * Die gemeinsamen Eingabefelder für Kontakte und Nutzerprofile (Raster mit zwei Spalten).
 * Mit `privacy` bekommt jedes wählbare Feld ein Schloss-Kästchen „privat“ (Name="private").
 * Mit `emailReadOnly` wird die E-Mail nur angezeigt (Login-Adresse von Konten).
 */
export function PersonFields({
  v,
  privacy,
  emailReadOnly,
  autoFocus,
}: {
  v?: Partial<PersonValues>;
  privacy?: PrivateCapable[];
  emailReadOnly?: boolean;
  autoFocus?: boolean;
}) {
  const tr = useT();
  const lock = (...keys: PrivateCapable[]) =>
    privacy && (
      <PrivacyToggle keys={keys} checked={keys.every((k) => privacy.includes(k))} />
    );
  return (
    <>
      <Field label={tr("Vorname")}>
        <Input name="firstName" defaultValue={v?.firstName} required autoFocus={autoFocus} autoComplete="off" maxLength={100} />
      </Field>
      <Field label={tr("Nachname")}>
        <Input name="lastName" defaultValue={v?.lastName} autoComplete="off" maxLength={100} />
      </Field>
      <Field label={tr("Firma")} extra={lock("company")}>
        <Input name="company" defaultValue={v?.company} maxLength={150} />
      </Field>
      <Field label={tr("Funktion oder Abteilung")} extra={lock("position")}>
        <Input name="position" defaultValue={v?.position} maxLength={100} />
      </Field>
      <Field label={tr("E-Mail")} hint={emailReadOnly ? tr("Anmelde-Adresse. Ändern unter „E-Mail-Adresse ändern“.") : undefined}>
        {emailReadOnly ? (
          <Input defaultValue={v?.email || "—"} readOnly disabled />
        ) : (
          <Input name="email" type="email" defaultValue={v?.email} maxLength={200} />
        )}
      </Field>
      <Field label={tr("Telefon")} extra={lock("phone")}>
        <Input name="phone" type="tel" defaultValue={v?.phone} maxLength={50} />
      </Field>
      <Field label={tr("Mobil")} extra={lock("mobile")}>
        <Input name="mobile" type="tel" defaultValue={v?.mobile} maxLength={50} />
      </Field>
      <Field label={tr("Geburtstag")} extra={lock("birthday")}>
        <DateInput name="birthday" defaultValue={v?.birthday} />
      </Field>
      <Field label={tr("Straße")} className="sm:col-span-2" extra={lock("street", "postalCode", "city")}>
        <Input name="street" defaultValue={v?.street} maxLength={150} />
      </Field>
      <Field label={tr("PLZ")}>
        <Input name="postalCode" defaultValue={v?.postalCode} inputMode="numeric" maxLength={20} />
      </Field>
      <Field label={tr("Ort")}>
        <Input name="city" defaultValue={v?.city} maxLength={100} />
      </Field>
    </>
  );
}

/** Kästchen „privat“ neben einer Feldbeschriftung. Mehrere Schlüssel = ein Kästchen für alle (Adresse). */
function PrivacyToggle({ keys, checked }: { keys: PrivateCapable[]; checked: boolean }) {
  const tr = useT();
  return (
    <label className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted" title={tr("Privat: nur für dich und Admins sichtbar. Sonst sieht es das Team.")}>
      <input
        type="checkbox"
        name="private"
        value={keys.join(",")}
        defaultChecked={checked}
        className="size-3.5 accent-[var(--accent)]"
      />
      <Lock className="size-3" /> {tr("privat")}
    </label>
  );
}
