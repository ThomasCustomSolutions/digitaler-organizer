"use client";

import { useT } from "@/components/i18n-provider";
import { Modal } from "@/components/modal";
import { useState, useTransition } from "react";
import { Search, Share2, UserPlus, X } from "lucide-react";
import { saveShares, type ShareInput } from "@/server/shares";
import { Button, ErrorText, Input, Select, cn } from "@/components/ui";
import { Avatar } from "@/components/user-menu";

type Level = "none" | "read" | "edit";
const levelText = { read: "Lesen", edit: "Bearbeiten" } as const;

/**
 * Freigabe-Fenster: oben stehen alle Personen mit Zugriff (mit Namen und Recht),
 * darunter lassen sich weitere Personen über eine Suche hinzufügen.
 * Der Knopf zeigt, mit wem bereits geteilt ist.
 */
export function ShareDialog({
  type,
  id,
  path,
  users,
  shares,
  ownerName,
}: {
  type: ShareInput["type"];
  id: string;
  path: string;
  users: { id: string; name: string; email: string }[];
  shares: { userId: string; canEdit: boolean }[];
  ownerName?: string;
}) {
  const tr = useT();
  const initial = Object.fromEntries(
    users.map((u) => {
      const s = shares.find((x) => x.userId === u.id);
      return [u.id, (s ? (s.canEdit ? "edit" : "read") : "none") as Level];
    }),
  );
  const [open, setOpen] = useState(false);
  const [levels, setLevels] = useState<Record<string, Level>>(initial);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const sharedUsers = users.filter((u) =>
    shares.some((s) => s.userId === u.id),
  );
  const withAccess = users.filter((u) => levels[u.id] !== "none");
  const q = query.trim().toLowerCase();
  const candidates = users.filter(
    (u) =>
      levels[u.id] === "none" &&
      (!q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)),
  );

  function save() {
    start(async () => {
      const res = await saveShares({
        type,
        id,
        path,
        entries: Object.entries(levels).map(([userId, level]) => ({
          userId,
          level,
        })),
      });
      if (res.error) setError(res.error);
      else setOpen(false);
    });
  }

  const names = sharedUsers.map((u) => u.name).join(", ");

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        title={names ? tr("Geteilt mit {names}", { names }) : tr("Mit anderen teilen")}
        onClick={() => {
          // Immer vom aktuellen Eintrag ausgehen: Beim Wechsel zwischen Listen bleibt
          // die Komponente erhalten, ihr Zustand würde sonst vom vorherigen Eintrag stammen.
          setLevels(initial);
          setQuery("");
          setError(undefined);
          setOpen(true);
        }}
      >
        <Share2 className="size-4" />
        {tr("Teilen")}{sharedUsers.length > 0 && (
          <span className="ml-1 flex -space-x-1.5">
            <span className="sr-only">{tr(", geteilt mit")}{" "}{names}</span>
            {sharedUsers.slice(0, 3).map((u) => (
              <span key={u.id} aria-hidden>
                <Avatar
                  name={u.name}
                  className="size-5 text-[9px] ring-2 ring-surface"
                />
              </span>
            ))}
            {sharedUsers.length > 3 && (
              <span className="grid size-5 place-items-center rounded-full bg-surface-2 text-[9px] font-semibold ring-2 ring-surface">
                +{sharedUsers.length - 3}
              </span>
            )}
          </span>
        )}
      </Button>
      {open && (
        <Modal
          label={tr("Freigeben")}
          onClose={() => setOpen(false)}
          className="max-w-md"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">{tr("Freigeben")}</h2>
            <button
              onClick={() => setOpen(false)}
              aria-label={tr("Schließen")}
              className="text-muted"
            >
              <X className="size-5" />
            </button>
          </div>

          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
            {tr("Personen mit Zugriff")}</h3>
          <ul className="mb-4 flex max-h-60 flex-col gap-1 overflow-y-auto">
            {ownerName && (
              <li className="flex items-center gap-3 rounded-lg px-1 py-1.5">
                <Avatar name={ownerName} />
                <p className="min-w-0 flex-1 truncate text-sm font-medium">
                  {ownerName}
                </p>
                <span className="px-2 text-xs text-muted">{tr("Eigentümer")}</span>
              </li>
            )}
            {withAccess.map((u) => (
              <li
                key={u.id}
                className="flex items-center gap-3 rounded-lg px-1 py-1.5"
              >
                <Avatar name={u.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{u.name}</p>
                  <p className="truncate text-xs text-muted">{u.email}</p>
                </div>
                <div className="w-32 shrink-0">
                  <Select
                    className="h-9"
                    aria-label={tr("Recht für {name}", { name: u.name })}
                    value={levels[u.id]}
                    onChange={(e) =>
                      setLevels({ ...levels, [u.id]: e.target.value as Level })
                    }
                  >
                    <option value="read">{tr(levelText.read)}</option>
                    <option value="edit">{tr(levelText.edit)}</option>
                  </Select>
                </div>
                <button
                  type="button"
                  onClick={() => setLevels({ ...levels, [u.id]: "none" })}
                  aria-label={tr("Zugriff für {name} entfernen", { name: u.name })}
                  title={tr("Zugriff entfernen")}
                  className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
            {withAccess.length === 0 && (
              <li className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted">
                {tr("Noch mit niemandem geteilt.")}</li>
            )}
          </ul>

          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
            {tr("Person hinzufügen")}</h3>
          {users.length === 0 ? (
            <p className="text-sm text-muted">
              {tr("Es gibt noch keine weiteren Nutzer.")}</p>
          ) : (
            <>
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr("Name oder Benutzername suchen …")}
                  aria-label={tr("Person suchen")}
                  className="pl-9"
                />
              </div>
              <ul className="flex max-h-48 flex-col gap-0.5 overflow-y-auto">
                {candidates.map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => setLevels({ ...levels, [u.id]: "read" })}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-1 py-1.5 text-left hover:bg-surface-2",
                      )}
                    >
                      <Avatar name={u.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {u.name}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {u.email}
                        </span>
                      </span>
                      <UserPlus
                        className="size-4 text-accent"
                        aria-label={tr("hinzufügen")}
                      />
                    </button>
                  </li>
                ))}
                {candidates.length === 0 && (
                  <li className="px-1 py-2 text-xs text-muted">
                    {q
                      ? tr("Niemand gefunden.")
                      : tr("Alle Personen haben schon Zugriff.")}
                  </li>
                )}
              </ul>
            </>
          )}
          <div className="mt-4">
            <ErrorText>{error}</ErrorText>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {tr("Abbrechen")}</Button>
            <Button onClick={save} disabled={pending || users.length === 0}>
              {tr("Speichern")}</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
