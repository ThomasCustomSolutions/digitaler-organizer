"use client";

import { useActionState, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui";
import { WIDGETS, type Widget } from "@/lib/dashboard";
import { saveDashboard } from "@/app/(app)/einstellungen/actions";

/** Knopf „Anpassen“ auf der Übersicht: Bereiche per Häkchen ein- und ausblenden. */
export function DashboardCustomizer({ hidden, available }: { hidden: Widget[]; available: Widget[] }) {
  const [open, setOpen] = useState(false);
  const [, action] = useActionState(async (prev: Awaited<ReturnType<typeof saveDashboard>>, fd: FormData) => {
    const res = await saveDashboard(prev, fd);
    setOpen(false);
    return res;
  }, undefined);
  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <SlidersHorizontal className="size-4" /> Anpassen
      </Button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Übersicht anpassen"
            className="w-full max-w-sm rounded-t-2xl border border-border bg-surface p-5 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Übersicht anpassen</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Schließen" className="text-muted">
                <X className="size-5" />
              </button>
            </div>
            <p className="mb-4 text-sm text-muted">Was soll auf deiner Übersicht erscheinen?</p>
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
                    {w.label}
                  </label>
                ))}
              </div>
              {/* Bereiche ohne Recht nicht mitschicken, aber ihren Zustand behalten */}
              {WIDGETS.filter((w) => !available.includes(w.key) && !hidden.includes(w.key)).map((w) => (
                <input key={w.key} type="hidden" name="widget" value={w.key} />
              ))}
              <SubmitButton>Speichern</SubmitButton>
            </ActionForm>
          </div>
        </div>
      )}
    </>
  );
}
