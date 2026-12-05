"use client";

import { useState } from "react";
import { Input, Select } from "@/components/ui";

/** Ordner wählen (eine Ebene) oder neuen Namen eintippen. Sendet das Feld `name`. */
export function FolderSelect({ name = "folder", folders, defaultValue = "" }: { name?: string; folders: string[]; defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue);
  const [creating, setCreating] = useState(false);
  const list = defaultValue && !folders.includes(defaultValue) ? [...folders, defaultValue] : folders;
  if (creating)
    return (
      <div className="flex gap-2">
        <Input
          name={name}
          autoFocus
          maxLength={80}
          placeholder="Name des neuen Ordners"
          aria-label="Name des neuen Ordners"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setCreating(false);
            }
          }}
        />
        <button type="button" onClick={() => setCreating(false)} className="shrink-0 text-sm text-muted hover:text-text">
          Abbrechen
        </button>
      </div>
    );
  return (
    <Select
      name={name}
      value={value}
      onChange={(e) => (e.target.value === "__neu__" ? setCreating(true) : setValue(e.target.value))}
    >
      <option value="">Ohne Ordner</option>
      {list.map((f) => (
        <option key={f} value={f}>
          {f}
        </option>
      ))}
      <option value="__neu__">+ Neuer Ordner …</option>
    </Select>
  );
}
