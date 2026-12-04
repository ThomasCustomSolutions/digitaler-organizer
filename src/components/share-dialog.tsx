"use client";

import { useState, useTransition } from "react";
import { Share2, X } from "lucide-react";
import { saveShares, type ShareInput } from "@/server/shares";
import { Button, ErrorText, Select } from "@/components/ui";
import { Avatar } from "@/components/user-menu";

type Level = "none" | "read" | "edit";

export function ShareDialog({
  type,
  id,
  path,
  users,
  shares,
}: {
  type: ShareInput["type"];
  id: string;
  path: string;
  users: { id: string; name: string; email: string }[];
  shares: { userId: string; canEdit: boolean }[];
}) {
  const initial = Object.fromEntries(
    users.map((u) => {
      const s = shares.find((x) => x.userId === u.id);
      return [u.id, (s ? (s.canEdit ? "edit" : "read") : "none") as Level];
    }),
  );
  const [open, setOpen] = useState(false);
  const [levels, setLevels] = useState<Record<string, Level>>(initial);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const count = shares.length;

  function save() {
    start(async () => {
      const res = await saveShares({
        type,
        id,
        path,
        entries: Object.entries(levels).map(([userId, level]) => ({ userId, level })),
      });
      if (res.error) setError(res.error);
      else setOpen(false);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => {
          // Immer vom aktuellen Eintrag ausgehen: Beim Wechsel zwischen Listen bleibt
          // die Komponente erhalten, ihr Zustand würde sonst vom vorherigen Eintrag stammen.
          setLevels(initial);
          setError(undefined);
          setOpen(true);
        }}
      >
        <Share2 className="size-4" />
        Teilen{count > 0 && ` (${count})`}
      </Button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-2xl border border-border bg-surface p-5 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Freigeben"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Freigeben</h2>
              <button onClick={() => setOpen(false)} aria-label="Schließen" className="text-muted">
                <X className="size-5" />
              </button>
            </div>
            {users.length === 0 ? (
              <p className="text-sm text-muted">Es gibt noch keine weiteren Nutzer.</p>
            ) : (
              <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
                {users.map((u) => (
                  <li key={u.id} className="flex items-center gap-3">
                    <Avatar name={u.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{u.name}</p>
                      <p className="truncate text-xs text-muted">{u.email}</p>
                    </div>
                    <Select
                      className="w-36"
                      value={levels[u.id]}
                      onChange={(e) => setLevels({ ...levels, [u.id]: e.target.value as Level })}
                    >
                      <option value="none">Kein Zugriff</option>
                      <option value="read">Lesen</option>
                      <option value="edit">Bearbeiten</option>
                    </Select>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4">
              <ErrorText>{error}</ErrorText>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Abbrechen
              </Button>
              <Button onClick={save} disabled={pending || users.length === 0}>
                Speichern
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
