"use client";

import { useState } from "react";
import { Globe, Lock } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { cn } from "@/components/ui";
import { FolderSelect, type FolderOption } from "@/components/folder-select";

/**
 * Ablage wählen: „Meine Dokumente“ (privat, Standard, mit Ordner) oder „Für alle“
 * (alle Nutzer mit Dokumente-Recht sehen die Datei, ohne Ordner). Sendet `ablage`
 * ("meine" | "alle") und bei „Meine Dokumente“ die Ordner-Felder.
 */
export function PlaceSelect({
  folders,
  defaultFolder,
  defaultForAll = false,
}: {
  folders: FolderOption[];
  defaultFolder?: string | null;
  defaultForAll?: boolean;
}) {
  const tr = useT();
  const [forAll, setForAll] = useState(defaultForAll);
  const option = (value: boolean, icon: React.ReactNode, label: string, hint: string) => (
    <label
      className={cn(
        "flex flex-1 cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
        forAll === value ? "border-accent bg-accent-soft" : "border-border bg-surface hover:bg-surface-2",
      )}
    >
      <input
        type="radio"
        name="ablage"
        value={value ? "alle" : "meine"}
        checked={forAll === value}
        onChange={() => setForAll(value)}
        className="sr-only"
      />
      <span className={cn("mt-0.5", forAll === value ? "text-accent" : "text-muted")}>{icon}</span>
      <span className="flex flex-col">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-muted">{hint}</span>
      </span>
    </label>
  );
  return (
    <div className="flex flex-col gap-3 sm:col-span-2">
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">{tr("Ablage")}</legend>
        <div className="flex flex-col gap-2 sm:flex-row">
          {option(false, <Lock className="size-4" />, tr("Meine Dokumente"), tr("Nur du (und wem du es freigibst)"))}
          {option(true, <Globe className="size-4" />, tr("Für alle"), tr("Alle Nutzer können die Datei sehen"))}
        </div>
      </fieldset>
      {!forAll && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{tr("Ordner")}</span>
          <FolderSelect folders={folders} defaultValue={defaultFolder} />
        </div>
      )}
    </div>
  );
}
