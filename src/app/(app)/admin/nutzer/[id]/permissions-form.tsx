"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Card, cn } from "@/components/ui";
import { MODULES, PERMISSIONS, type Perm } from "@/lib/permissions";
import { setPermissions } from "../actions";

const groups = [...new Set(PERMISSIONS.map((p) => p.group))];

/** Checkboxen für alle Einzelrechte. Abhängige Rechte werden mitgeschaltet. */
export function PermissionsForm({
  userId,
  initial,
  disabled,
  saved,
}: {
  userId: string;
  initial: Perm[];
  disabled?: boolean;
  saved?: boolean;
}) {
  const tr = useT();
  const [state, action] = useActionState(setPermissions.bind(null, userId), undefined);
  const [perms, setPerms] = useState(() => new Set<Perm>(initial));
  const [dirty, setDirty] = useState(false);

  function toggle(key: Perm, on: boolean) {
    const next = new Set(perms);
    if (key.startsWith("api.")) {
      // API: "schreiben" braucht "lesen"
      const base = key.replace(/\.(lesen|schreiben)$/, "");
      if (on) next.add(key);
      else next.delete(key);
      if (on && key.endsWith(".schreiben")) next.add(`${base}.lesen` as Perm);
      if (!on && key.endsWith(".lesen")) next.delete(`${base}.schreiben` as Perm);
      setPerms(next);
      setDirty(true);
      return;
    }
    const [mod, level] = key.split(".");
    const isModule = MODULES.some((m) => m.key === mod);
    const order = ["sehen", "anlegen", "alle"];
    if (on) {
      next.add(key);
      // "alle" braucht "anlegen", "anlegen" braucht "sehen"
      if (isModule) order.slice(0, order.indexOf(level)).forEach((l) => next.add(`${mod}.${l}` as Perm));
    } else {
      next.delete(key);
      if (isModule) order.slice(order.indexOf(level) + 1).forEach((l) => next.delete(`${mod}.${l}` as Perm));
    }
    setPerms(next);
    setDirty(true);
  }

  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {groups.map((g) => (
          <Card key={g} className="p-4">
            <h2 className="mb-3 font-semibold">{tr(g)}</h2>
            <div className="flex flex-col gap-3">
              {PERMISSIONS.filter((p) => p.group === g).map((p) => (
                <label key={p.key} className={cn("flex items-start gap-3", disabled ? "opacity-70" : "cursor-pointer")}>
                  <input
                    type="checkbox"
                    name="perm"
                    value={p.key}
                    checked={perms.has(p.key)}
                    disabled={disabled}
                    onChange={(e) => toggle(p.key, e.target.checked)}
                    className="mt-0.5 size-4 accent-[var(--accent)]"
                  />
                  <span>
                    <span className="block text-sm font-medium">{tr(p.label)}</span>
                    <span className="block text-xs text-muted">{tr(p.hint)}</span>
                  </span>
                </label>
              ))}
            </div>
          </Card>
        ))}
      </div>
      {!disabled && (
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton>{tr("Rechte speichern")}</SubmitButton>
          {saved && !dirty && <span className="text-sm text-success">{tr("Rechte gespeichert.")}</span>}
          {state?.error && <span className="text-sm text-danger">{state.error}</span>}
        </div>
      )}
    </ActionForm>
  );
}
