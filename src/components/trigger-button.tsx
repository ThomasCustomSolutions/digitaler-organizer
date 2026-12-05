"use client";

import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui";

/**
 * Hauptknopf im Seitenkopf, der eine Aktion weiter unten auf der Seite auslöst
 * (z. B. das Fenster „Neue Aufgabe“ oder die Dateiauswahl). Die Komponente dort
 * hört auf das gleichnamige Fenster-Ereignis.
 */
export function TriggerButton({ event, children }: { event: string; children: ReactNode }) {
  return (
    <button type="button" className={buttonClass()} onClick={() => window.dispatchEvent(new Event(event))}>
      {children}
    </button>
  );
}
