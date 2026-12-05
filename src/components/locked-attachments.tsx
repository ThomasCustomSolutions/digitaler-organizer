"use client";

import { useT } from "@/components/i18n-provider";
import { Lock } from "lucide-react";

/** Hinweis auf Anhänge, die der Nutzer nicht öffnen darf (ohne Dateinamen). */
export function LockedAttachments({ locked }: { locked?: { owner: string; count: number }[] }) {
  const tr = useT();
  if (!locked?.length) return null;
  return (
    <ul className="flex flex-col gap-1">
      {locked.map((l) => (
        <li key={l.owner} className="flex items-center gap-1.5 text-xs text-muted">
          <Lock className="size-3.5 shrink-0" />
          {l.count === 1
            ? tr("1 weiterer Anhang von {owner} – kein Zugriff, bei {owner} anfragen.", { owner: l.owner })
            : tr("{count} weitere Anhänge von {owner} – kein Zugriff, bei {owner} anfragen.", { count: l.count, owner: l.owner })}
        </li>
      ))}
    </ul>
  );
}
