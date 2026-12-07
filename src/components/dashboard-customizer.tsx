"use client";

import { useT } from "@/components/i18n-provider";
import { useActionState, useState } from "react";
import { ChartLine, CheckSquare, LayoutGrid, SlidersHorizontal, User, Users, X } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui";
import { Modal } from "@/components/modal";
import { WIDGETS, type Widget } from "@/lib/dashboard";
import { saveDashboard } from "@/app/(app)/einstellungen/actions";

/**
 * Knopf „Anpassen“ auf der Übersicht: Bereiche per Häkchen ein- und ausblenden.
 * Zweite Spalte: gespeicherte eigene Auswertungen, die als eigener Bereich erscheinen sollen.
 * Admins wählen darunter „Nur ich / Alles“ für die Aufgaben-Kacheln und den Aufgaben-Bereich.
 */
export function DashboardCustomizer({
  hidden,
  available,
  reports,
  shownReports,
  scope,
}: {
  hidden: Widget[];
  available: Widget[];
  reports: { id: string; name: string }[];
  /** IDs der Auswertungen, die gerade auf der Übersicht stehen */
  shownReports: string[];
  /** Nur bei Admins gesetzt: aktuelle Wahl „Nur ich“ oder „Alles“ */
  scope?: "ich" | "alle";
}) {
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
        <Modal label={tr("Übersicht anpassen")} onClose={() => setOpen(false)} className="max-w-xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">{tr("Übersicht anpassen")}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label={tr("Schließen")} className="text-muted">
                <X className="size-5" />
              </button>
            </div>
            <p className="mb-4 text-sm text-muted">{tr("Was soll auf deiner Übersicht erscheinen?")}</p>
            <ActionForm action={action} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <fieldset className="flex flex-col gap-2.5">
                  <legend className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
                    <LayoutGrid className="size-3.5" /> {tr("Bereiche")}
                  </legend>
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
                </fieldset>
                <fieldset className="flex flex-col gap-2.5">
                  <legend className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
                    <ChartLine className="size-3.5" /> {tr("Eigene Auswertungen")}
                  </legend>
                  <input type="hidden" name="berichte" value="1" />
                  {reports.length === 0 ? (
                    <p className="text-sm text-muted">
                      {tr("Noch keine gespeichert.")}{" "}
                      <Link href="/auswertungen?ansicht=eigene" className="text-accent hover:underline" onClick={() => setOpen(false)}>
                        {tr("Auswertung erstellen")}
                      </Link>
                    </p>
                  ) : (
                    reports.map((r) => (
                      <label key={r.id} className="flex cursor-pointer items-center gap-3 text-sm">
                        <input
                          type="checkbox"
                          name="bericht"
                          value={r.id}
                          defaultChecked={shownReports.includes(r.id)}
                          className="size-4 accent-[var(--accent)]"
                        />
                        <span className="min-w-0 truncate">{r.name}</span>
                      </label>
                    ))
                  )}
                </fieldset>
              </div>
              {scope && (
                <fieldset className="flex flex-col gap-2.5 border-t border-border pt-4">
                  <legend className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
                    <CheckSquare className="size-3.5" /> {tr("Aufgaben auf der Übersicht")}
                  </legend>
                  <p className="-mt-1 text-sm text-muted">
                    {tr("Gilt für die Kacheln „Offene Aufgaben“, „Überfällige Aufgaben“, „In Arbeit“ und den Bereich „Meine Aufgaben“. Eigene Auswertungen bleiben unverändert.")}
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(
                      [
                        { value: "ich", label: "Nur ich", hint: "Nur deine Aufgaben", icon: User },
                        { value: "alle", label: "Alles", hint: "Alle Aufgaben des Teams", icon: Users },
                      ] as const
                    ).map(({ value, label, hint, icon: Icon }) => (
                      <label
                        key={value}
                        className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft"
                      >
                        <input type="radio" name="scope" value={value} defaultChecked={scope === value} className="size-4 accent-[var(--accent)]" />
                        <Icon className="size-4 shrink-0 text-muted" />
                        <span className="flex flex-col">
                          <span className="font-medium">{tr(label)}</span>
                          <span className="text-xs text-muted">{tr(hint)}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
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
