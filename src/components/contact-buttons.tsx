"use client";

import { useT } from "@/components/i18n-provider";
import { Mail, Phone, Smartphone } from "lucide-react";
import { cn } from "@/components/ui";

const telHref = (n: string) => `tel:${n.replace(/[^\d+]/g, "")}`;

/**
 * Runde Knöpfe „E-Mail schreiben“ und „Anrufen“ überall, wo Kontakte erscheinen.
 * Es erscheinen nur Knöpfe für vorhandene Angaben. Mobil hat Vorrang vor Festnetz,
 * mit `both` gibt es beide Telefon-Knöpfe.
 */
export function ContactButtons({
  email,
  phone,
  mobile,
  both = false,
  size = "md",
  className,
}: {
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  both?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const tr = useT();
  const btn = cn(
    "grid shrink-0 place-items-center rounded-full border border-border bg-surface text-accent transition hover:bg-accent hover:text-accent-text",
    size === "sm" ? "size-8" : "size-9",
  );
  const icon = size === "sm" ? "size-3.5" : "size-4";
  const phones = both ? [mobile && { n: mobile, m: true }, phone && { n: phone, m: false }] : [mobile ? { n: mobile, m: true } : phone ? { n: phone, m: false } : null];
  if (!email && !phone && !mobile) return null;
  return (
    <span className={cn("flex items-center gap-1.5", className)}>
      {email && (
        <a href={`mailto:${email}`} className={btn} title={tr("E-Mail an {email}", { email })} aria-label={tr("E-Mail an {email}", { email })}>
          <Mail className={icon} />
        </a>
      )}
      {phones.filter((p): p is { n: string; m: boolean } => !!p).map((p) => (
        <a key={p.n} href={telHref(p.n)} className={btn} title={tr("Anrufen: {phone}", { phone: p.n })} aria-label={tr("Anrufen: {phone}", { phone: p.n })}>
          {p.m ? <Smartphone className={icon} /> : <Phone className={icon} />}
        </a>
      ))}
    </span>
  );
}
