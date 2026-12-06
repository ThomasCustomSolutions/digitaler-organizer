import { Crown, UserCheck } from "lucide-react";
import type { Tr } from "@/lib/i18n";
import { cn } from "@/components/ui";

/** Meine Rolle bei einem Termin: Organisator (selbst angelegt) oder Teilnehmer (eingeladen). */
export type EventRole = "organizer" | "participant" | null | undefined;

/** Rolle aus Besitzer und Freigaben bestimmen (null = z. B. nur öffentlich sichtbar). */
export function eventRole(e: { ownerId: string; shares?: { userId: string }[] }, userId: string | undefined): EventRole {
  if (!userId) return null;
  if (e.ownerId === userId) return "organizer";
  return e.shares?.some((s) => s.userId === userId) ? "participant" : null;
}

/** Kleines Symbol (Krone = Organisator, Haken = Teilnehmer) für enge Stellen im Kalender. */
export function RoleMark({ role, tr, className }: { role: EventRole; tr: Tr; className?: string }) {
  if (!role) return null;
  const label = role === "organizer" ? tr("Organisator") : tr("Teilnehmer");
  const Icon = role === "organizer" ? Crown : UserCheck;
  return (
    <span title={label} className={cn("inline-flex shrink-0", className)}>
      <Icon className="size-3 shrink-0 text-muted" aria-label={label} />
    </span>
  );
}

/** Beschriftetes Kennzeichen für Listen und die Terminansicht. */
export function RoleBadge({ role, tr, owner }: { role: EventRole; tr: Tr; owner?: string }) {
  if (!role) return null;
  const Icon = role === "organizer" ? Crown : UserCheck;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        role === "organizer" ? "bg-accent-soft text-accent" : "bg-success-soft text-success",
      )}
    >
      <Icon className="size-3" />
      {role === "organizer" ? tr("Organisator") : owner ? tr("Teilnehmer · von {name}", { name: owner }) : tr("Teilnehmer")}
    </span>
  );
}
