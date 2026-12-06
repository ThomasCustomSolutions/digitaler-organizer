"use client";

import { useT } from "@/components/i18n-provider";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Folder, Globe, Inbox, LayoutTemplate, Users } from "lucide-react";
import { Modal } from "@/components/modal";
import { Button, Input, cn } from "@/components/ui";
import type { LinkOption } from "@/components/link-picker";

type Node = { key: string; name: string; icon?: "ablage" | "alle" | "geteilt" | "vorlagen"; children: Map<string, Node>; files: LinkOption[] };

const node = (key: string, name: string, icon?: Node["icon"]): Node => ({ key, name, icon, children: new Map(), files: [] });

/** Baum aus den Optionen: Meine Dokumente (mit Ordnern), Für alle, Mit mir geteilt (je Person), Vorlagen. */
function buildTree(options: LinkOption[], tr: (s: string) => string) {
  const root = node("", "");
  const top = {
    mine: node("mine", tr("Meine Dokumente"), "ablage"),
    alle: node("alle", tr("Für alle"), "alle"),
    shared: node("shared", tr("Mit mir geteilt"), "geteilt"),
    vorlagen: node("vorlagen", tr("Vorlagen"), "vorlagen"),
  };
  for (const o of options) {
    const g = (o.group as keyof typeof top) ?? "mine";
    let cur = top[g] ?? top.mine;
    const parts = [...(g === "shared" ? [o.groupName ?? "?"] : []), ...(o.path ? o.path.split("/") : [])];
    for (const p of parts) {
      const k = `${cur.key}/${p}`;
      if (!cur.children.has(p)) cur.children.set(p, node(k, p));
      cur = cur.children.get(p)!;
    }
    cur.files.push(o);
  }
  for (const t of Object.values(top)) if (t.children.size || t.files.length) root.children.set(t.key, t);
  return root;
}

const count = (n: Node): number => n.files.length + [...n.children.values()].reduce((a, c) => a + count(c), 0);

/**
 * Popup „Aus Ordnern wählen“: Dokumente wie im Datei-Explorer durch den Ordnerbaum
 * suchen und mehrere auf einmal an einen Termin oder eine Aufgabe hängen.
 */
export function DocumentBrowser({
  options,
  chosen,
  onPick,
  onClose,
}: {
  options: LinkOption[];
  chosen: Set<string>;
  onPick: (list: LinkOption[]) => void;
  onClose: () => void;
}) {
  const tr = useT();
  const tree = useMemo(() => buildTree(options, tr), [options, tr]);
  // Gibt es nur eigene Dateien, gleich die Ablage öffnen
  const [path, setPath] = useState<Node[]>(() => (tree.children.size === 1 ? [tree, ...tree.children.values()] : [tree]));
  const [sel, setSel] = useState<Map<string, LinkOption>>(new Map());
  const [q, setQ] = useState("");
  const cur = path[path.length - 1];
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = terms.length
    ? options.filter((o) => terms.every((t) => `${o.label} ${o.path ?? ""} ${o.groupName ?? ""}`.toLowerCase().includes(t))).slice(0, 50)
    : null;
  const files = hits ?? cur.files;
  const toggle = (o: LinkOption) =>
    setSel((s) => {
      const n = new Map(s);
      if (n.has(o.id)) n.delete(o.id);
      else n.set(o.id, o);
      return n;
    });
  const Icon = ({ n }: { n: Node }) =>
    n.icon === "ablage" ? <Inbox className="size-4" /> : n.icon === "alle" ? <Globe className="size-4" /> : n.icon === "geteilt" ? <Users className="size-4" /> : n.icon === "vorlagen" ? <LayoutTemplate className="size-4" /> : <Folder className="size-4" />;

  return createPortal(
    <Modal label={tr("Dokumente aus Ordnern wählen")} onClose={onClose} className="flex max-h-[85dvh] max-w-xl flex-col">
      <h2 className="mb-3 text-lg font-semibold">{tr("Dokumente aus Ordnern wählen")}</h2>
      <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("In allen Ordnern suchen …")} aria-label={tr("Suchen")} className="mb-3" />
      {!hits && (
        <nav aria-label={tr("Pfad")} className="mb-2 flex flex-wrap items-center gap-1 text-sm">
          {path.map((n, i) => (
            <span key={n.key || "root"} className="inline-flex items-center gap-1">
              {i > 0 && <ChevronRight className="size-3.5 text-muted" />}
              <button
                type="button"
                onClick={() => setPath(path.slice(0, i + 1))}
                className={i === path.length - 1 ? "font-semibold" : "text-muted hover:text-text"}
              >
                {i === 0 ? tr("Übersicht") : n.name}
              </button>
            </span>
          ))}
        </nav>
      )}
      <ul className="-mx-2 min-h-40 flex-1 overflow-auto">
        {!hits &&
          [...cur.children.values()]
            .sort((a, b) => (cur === tree ? 0 : a.name.localeCompare(b.name, "de", { numeric: true })))
            .map((c) => (
              <li key={c.key}>
                <button type="button" onClick={() => setPath([...path, c])} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-2">
                  <span className="text-accent">
                    <Icon n={c} />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                  <span className="text-xs text-muted">{count(c)}</span>
                  <ChevronRight className="size-4 text-muted" />
                </button>
              </li>
            ))}
        {files.map((o) => {
          const already = chosen.has(o.id);
          return (
            <li key={o.id}>
              <label className={cn("flex items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-surface-2", already && "opacity-60")}>
                <input
                  type="checkbox"
                  checked={already || sel.has(o.id)}
                  disabled={already}
                  onChange={() => toggle(o)}
                  className="size-4 accent-[var(--accent)]"
                />
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {hits && (o.path || o.groupName) && (
                  <span className="max-w-[45%] truncate text-xs text-muted">{[o.group === "shared" ? o.groupName : null, o.path?.replaceAll("/", " › ")].filter(Boolean).join(" · ")}</span>
                )}
                {already && <span className="text-xs text-muted">{tr("angehängt")}</span>}
              </label>
            </li>
          );
        })}
        {files.length === 0 && (hits || cur.children.size === 0) && <li className="px-2 py-6 text-center text-sm text-muted">{tr("Keine Dokumente")}</li>}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
        <Button
          type="button"
          disabled={sel.size === 0}
          onClick={() => {
            onPick([...sel.values()]);
            onClose();
          }}
        >
          {sel.size > 1 ? tr("{n} Dokumente anhängen", { n: sel.size }) : tr("Anhängen")}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {tr("Abbrechen")}
        </Button>
      </div>
    </Modal>,
    document.body,
  );
}
