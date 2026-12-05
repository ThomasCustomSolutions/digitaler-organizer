"use client";

import { useT } from "@/components/i18n-provider";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { cn } from "@/components/ui";
import { moveDocument } from "./actions";

const TYPE = "application/x-organizer-dokument";

/** Dokument-Zeile, die man auf einen Ordner ziehen kann. */
export function DraggableDoc({ id, enabled, children }: { id: string; enabled: boolean; children: ReactNode }) {
  const tr = useT();
  if (!enabled) return <li>{children}</li>;
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(TYPE, id);
        e.dataTransfer.effectAllowed = "move";
      }}
      title={tr("Auf einen Ordner links ziehen, um die Datei zu verschieben")}
    >
      {children}
    </li>
  );
}

/** Ordner-Eintrag, auf den Dokumente gezogen werden können. */
export function FolderDrop({ folder, children }: { folder: string; children: ReactNode }) {
  const [over, setOver] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        const id = e.dataTransfer.getData(TYPE);
        setOver(false);
        if (!id) return;
        e.preventDefault();
        start(async () => {
          const res = await moveDocument(id, folder);
          if (res.error) alert(res.error);
          router.refresh();
        });
      }}
      className={cn("shrink-0 rounded-lg", over && "ring-2 ring-accent", pending && "opacity-60")}
    >
      {children}
    </div>
  );
}
