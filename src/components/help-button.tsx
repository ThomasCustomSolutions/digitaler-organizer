"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { CircleHelp, X } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { Modal } from "@/components/modal";
import { helpKeyFor } from "@/lib/help";
import type { HelpText } from "@/lib/help-content";

type Loaded = { page: HelpText; general: string };

/**
 * Fragezeichen oben rechts: öffnet ein kleines Fenster, das die aktuelle Seite
 * und ihre Funktionen kurz erklärt. Die Texte werden erst beim ersten Öffnen
 * nachgeladen, damit sie die Seiten nicht langsamer machen.
 */
export function HelpButton() {
  const tr = useT();
  const pathname = usePathname();
  const key = helpKeyFor(pathname);
  const [help, setHelp] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(false);

  if (!key) return null;

  const open = async () => {
    setLoading(true);
    try {
      const { HELP, HELP_GENERAL } = await import("@/lib/help-content");
      const lang = tr.locale === "en" ? "en" : "de";
      setHelp({ page: HELP[key][lang], general: HELP_GENERAL[lang] });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={open}
        disabled={loading}
        aria-label={tr("Hilfe zu dieser Seite")}
        title={tr("Hilfe zu dieser Seite")}
        aria-haspopup="dialog"
        className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-text disabled:opacity-60"
      >
        <CircleHelp className="size-5" />
      </button>
      {/* Per Portal an den Seitenrand hängen: Der Seitenkopf hat am PC einen Unschärfe-Effekt,
          der feste Ebenen sonst auf seine Höhe beschränkt (Klick daneben ginge ins Leere). */}
      {help &&
        createPortal(
          <Modal
            label={tr("Hilfe: {title}", { title: help.page.title })}
            onClose={() => setHelp(null)}
            className="max-h-[85dvh] max-w-md overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <h2 className="flex items-center gap-2 font-semibold">
                <CircleHelp className="size-5 shrink-0 text-accent" />
                {help.page.title}
              </h2>
              <button
                type="button"
                onClick={() => setHelp(null)}
                aria-label={tr("Schließen")}
                className="-m-1 rounded-md p-1 text-muted hover:text-text"
              >
                <X className="size-5" />
              </button>
            </div>
            <p className="mb-3 text-sm">{help.page.intro}</p>
            <ul className="mb-4 flex list-disc flex-col gap-1.5 pl-5 text-sm marker:text-accent">
              {help.page.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <p className="border-t border-border pt-3 text-xs text-muted">
              {help.general}
            </p>
          </Modal>,
          document.body,
        )}
    </>
  );
}
