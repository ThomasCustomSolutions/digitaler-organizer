"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui";
import { Modal } from "@/components/modal";
import { WIDGETS, type Widget } from "@/lib/dashboard";
import { saveDashboard } from "@/app/(app)/einstellungen/actions";

/** Knopf „Anpassen“ auf der Übersicht: Bereiche per Häkchen ein- und ausblenden. */
export function DashboardCustomizer({ hidden, available }: { hidden: Widget[]; available: Widget[] }) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  const [, action] = useActionState(async (prev: Awaited<ReturnType<typeof saveDashboard>>, fd: FormData) => {
    const res = await saveDashboard(prev, fd);
    setOpen(false);
    return res;
  }, undefined);
  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <SlidersHorizontal className="size-4" /> {tr("Anpassen")}</Button>
      {open && (
        <Modal label={tr("Übersicht anpassen")} onClose={() => setOpen(false)} className="max-w-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">{tr("Übersicht anpassen")}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label={tr("Schließen")} className="text-muted">
                <X className="size-5" />
              </button>
            </div>
            <p className="mb-4 text-sm text-muted">{tr("Was soll auf deiner Übersicht erscheinen?")}</p>
            <ActionForm action={action} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2.5">
                {WIDGETS.filter((w) => available.includes(w.key)).map((w) => (
                  <label key={w.key} className="flex cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      name="widget"
                      value={w.key}
                      defaultChecked={!hidden.includes(w.key)}
                      className="size-4 accent-[var(--accent)]"
                    />
                    {tr(w.label)}
                  </label>
                ))}
              </div>
              {/* Bereiche ohne Recht nicht mitschicken, aber ihren Zustand behalten */}
              {WIDGETS.filter((w) => !available.includes(w.key) && !hidden.includes(w.key)).map((w) => (
                <input key={w.key} type="hidden" name="widget" value={w.key} />
              ))}
              <SubmitButton>{tr("Speichern")}</SubmitButton>
            </ActionForm>
        </Modal>
      )}
    </>
  );
}
