import { Lock } from "lucide-react";

/** Hinweis auf Anhänge, die der Nutzer nicht öffnen darf (ohne Dateinamen). */
export function LockedAttachments({ locked }: { locked?: { owner: string; count: number }[] }) {
  if (!locked?.length) return null;
  return (
    <ul className="flex flex-col gap-1">
      {locked.map((l) => (
        <li key={l.owner} className="flex items-center gap-1.5 text-xs text-muted">
          <Lock className="size-3.5 shrink-0" />
          {l.count === 1 ? "1 weiterer Anhang" : `${l.count} weitere Anhänge`} von {l.owner} – kein Zugriff, bei {l.owner} anfragen.
        </li>
      ))}
    </ul>
  );
}
