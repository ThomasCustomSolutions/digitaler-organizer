"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { ChevronRight, Folder, FolderOpen, Globe, Inbox, Users, FolderTree as TreeIcon, LayoutTemplate } from "lucide-react";
import { cn } from "@/components/ui";
import { moveDocuments } from "./actions";

const TYPE = "application/x-organizer-dokument";

/** Knoten des Ordnerbaums, wie ihn der Server liefert. */
export type TreeNode = { id: string; name: string; count: number; total: number; children: TreeNode[] };

/** Dokument-Zeile, die man auf einen Ordner ziehen kann. Mehrere markierte werden zusammen verschoben. */
export function DraggableDoc({ id, enabled, children, className }: { id: string; enabled: boolean; children: ReactNode; className?: string }) {
  const tr = useT();
  if (!enabled) return <li className={className}>{children}</li>;
  return (
    <li
      draggable
      className={className}
      onDragStart={(e) => {
        // Gehört die Zeile zur Auswahl, wandern alle markierten Dateien mit
        const checked = [...document.querySelectorAll<HTMLInputElement>("input[data-doc-select]:checked")].map((x) => x.value);
        const ids = checked.includes(id) ? checked : [id];
        e.dataTransfer.setData(TYPE, ids.join(","));
        e.dataTransfer.effectAllowed = "move";
      }}
      title={tr("Auf einen Ordner ziehen, um die Datei zu verschieben")}
    >
      {children}
    </li>
  );
}

/** Ordner-Eintrag, auf den Dokumente gezogen werden können. folderId null = oberste Ebene. */
export function FolderDrop({ folderId, children, className }: { folderId: string | null; children: ReactNode; className?: string }) {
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
        const ids = e.dataTransfer.getData(TYPE).split(",").filter(Boolean);
        setOver(false);
        if (!ids.length) return;
        e.preventDefault();
        start(async () => {
          const res = await moveDocuments(ids, folderId);
          if (res.error) alert(res.error);
          router.refresh();
        });
      }}
      className={cn("rounded-lg", over && "ring-2 ring-accent", pending && "opacity-60", className)}
    >
      {children}
    </div>
  );
}

const STORE = "ordner-offen";

/**
 * Ordnerbaum links: aufklappbar (Zustand bleibt im Browser gespeichert), der aktuelle
 * Ordner und seine Eltern sind immer offen. Jeder Ordner ist Ablageziel beim Ziehen.
 */
export function FolderTree({
  roots,
  current,
  ancestors,
  looseCount,
  forAllCount,
  sharedCount,
  templateCount,
  hrefFor,
  canMove,
}: {
  roots: TreeNode[];
  /** id des offenen Ordners, "ablage", "fueralle", "geteilt", "vorlagen" oder null (alle) */
  current: string | null;
  ancestors: string[];
  looseCount: number;
  forAllCount: number;
  sharedCount: number;
  templateCount: number;
  hrefFor: Record<string, string>;
  canMove: boolean;
}) {
  const tr = useT();
  const [open, setOpen] = useState<Set<string>>(() => new Set(ancestors));
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "[]") as string[];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- gespeicherter Zustand erst nach dem Laden lesbar
      setOpen((o) => new Set([...o, ...saved]));
    } catch {}
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- beim Wechsel des Ordners die Eltern aufklappen
    setOpen((o) => (ancestors.every((a) => o.has(a)) ? o : new Set([...o, ...ancestors])));
  }, [ancestors]);
  const toggle = (id: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      localStorage.setItem(STORE, JSON.stringify([...n].slice(-200)));
      return n;
    });

  const row = (active: boolean) =>
    cn(
      "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-sm",
      active ? "bg-accent-soft font-medium text-accent" : "hover:bg-surface-2",
    );
  const node = (n: TreeNode, depth: number): ReactNode => {
    const isOpen = open.has(n.id);
    const item = (
      <div className="flex items-center" style={{ paddingLeft: `${depth * 14}px` }}>
        {n.children.length > 0 ? (
          <button
            type="button"
            onClick={() => toggle(n.id)}
            aria-label={isOpen ? tr("Zuklappen") : tr("Aufklappen")}
            aria-expanded={isOpen}
            className="grid size-6 shrink-0 place-items-center rounded text-muted hover:bg-surface-2 hover:text-text"
          >
            <ChevronRight className={cn("size-3.5 transition-transform", isOpen && "rotate-90")} />
          </button>
        ) : (
          <span className="size-6 shrink-0" />
        )}
        <Link prefetch={false} href={hrefFor[n.id]} className={row(current === n.id)} aria-current={current === n.id ? "page" : undefined}>
          {current === n.id || isOpen ? <FolderOpen className="size-4 shrink-0" /> : <Folder className="size-4 shrink-0" />}
          <span className="truncate">{n.name}</span>
          {n.total > 0 && <span className="ml-auto text-xs font-normal text-muted tabular-nums">{n.total}</span>}
        </Link>
      </div>
    );
    return (
      <li key={n.id}>
        {canMove ? <FolderDrop folderId={n.id}>{item}</FolderDrop> : item}
        {isOpen && n.children.length > 0 && <ul>{n.children.map((c) => node(c, depth + 1))}</ul>}
      </li>
    );
  };

  const ablage = (
    <Link prefetch={false} href={hrefFor.ablage} className={row(current === "ablage")}>
      <Inbox className="size-4 shrink-0" /> {tr("Meine Dokumente")}
      {looseCount > 0 && <span className="ml-auto text-xs font-normal text-muted tabular-nums">{looseCount}</span>}
    </Link>
  );
  return (
    <nav aria-label={tr("Ordner")} className="flex flex-col gap-0.5">
      <Link prefetch={false} href={hrefFor.alle} className={row(current === null)}>
        <TreeIcon className="size-4 shrink-0" /> {tr("Alle Dateien")}
      </Link>
      {canMove ? <FolderDrop folderId={null}>{ablage}</FolderDrop> : ablage}
      <ul className="flex flex-col gap-0.5">{roots.map((r) => node(r, 1))}</ul>
      <Link prefetch={false} href={hrefFor.fueralle} className={cn(row(current === "fueralle"), "mt-1")}>
        <Globe className="size-4 shrink-0" /> {tr("Für alle")}
        {forAllCount > 0 && <span className="ml-auto text-xs font-normal text-muted tabular-nums">{forAllCount}</span>}
      </Link>
      {sharedCount > 0 && (
        <Link prefetch={false} href={hrefFor.geteilt} className={cn(row(current === "geteilt"), "mt-1")}>
          <Users className="size-4 shrink-0" /> {tr("Mit mir geteilt")}
          <span className="ml-auto text-xs font-normal text-muted tabular-nums">{sharedCount}</span>
        </Link>
      )}
      <Link prefetch={false} href={hrefFor.vorlagen} className={cn(row(current === "vorlagen"), "mt-1 border-t border-border pt-2")}>
        <LayoutTemplate className="size-4 shrink-0" /> {tr("Vorlagen")}
        <span className="ml-auto text-xs font-normal text-muted">{templateCount}</span>
      </Link>
    </nav>
  );
}
