"use client";

import { useT } from "@/components/i18n-provider";
import { useState } from "react";
import { FolderPlus, X } from "lucide-react";
import { Input, Select } from "@/components/ui";

export type FolderOption = { id: string; name: string; depth: number; path: string };

/**
 * Ordner aus dem eigenen Baum wählen (eingerückt wie im Baum) und optional darin
 * einen neuen Unterordner anlegen. Sendet die Felder `folderId` und `newFolder`.
 */
export function FolderSelect({
  folders,
  defaultValue = "",
  onChange,
}: {
  folders: FolderOption[];
  defaultValue?: string | null;
  onChange?: (folderId: string) => void;
}) {
  const tr = useT();
  const [value, setValue] = useState(defaultValue ?? "");
  const [creating, setCreating] = useState(false);
  const parent = folders.find((f) => f.id === value);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Select
          name="folderId"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            onChange?.(e.target.value);
          }}
          aria-label={tr("Ordner")}
          className="min-w-0 flex-1"
        >
          <option value="">{tr("Meine Dokumente (oberste Ebene)")}</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id} title={f.path}>
              {"   ".repeat(f.depth + 1)}
              {f.depth > 0 ? "└ " : ""}
              {f.name}
            </option>
          ))}
        </Select>
        {!creating && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-text"
            title={tr("Neuen Unterordner anlegen")}
          >
            <FolderPlus className="size-4" /> <span className="hidden sm:inline">{tr("Neu")}</span>
          </button>
        )}
      </div>
      {creating && (
        <div className="flex items-center gap-2">
          <Input
            name="newFolder"
            autoFocus
            maxLength={80}
            placeholder={parent ? tr("Neuer Unterordner in „{name}“", { name: parent.name }) : tr("Name des neuen Ordners")}
            aria-label={tr("Name des neuen Ordners")}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setCreating(false);
              }
              if (e.key === "Enter") e.preventDefault();
            }}
          />
          <button type="button" onClick={() => setCreating(false)} aria-label={tr("Abbrechen")} className="shrink-0 text-muted hover:text-text">
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
