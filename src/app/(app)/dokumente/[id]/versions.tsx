"use client";

import { useT } from "@/components/i18n-provider";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, FileUp, History, RotateCcw } from "lucide-react";
import { Modal } from "@/components/modal";
import { Badge, Button, Card, ErrorText, cn } from "@/components/ui";
import { ACCEPT, ALLOWED_HINT, MAX_UPLOAD_MB, checkFiles, extensionOf } from "@/lib/file-types";
import { restoreDocumentVersion, uploadVersion } from "../actions";

/**
 * Knopf „Neue Version“ mit Popup: Datei ziehen oder auswählen, dann ersetzen.
 * Name, Ordner, Freigaben und Verknüpfungen bleiben, die alte Fassung kommt in den Verlauf.
 */
export function NewVersionButton({ id, name, version }: { id: string; name: string; version: number }) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <FileUp className="size-4" /> {tr("Neue Version")}
      </Button>
      {open && <NewVersionDialog id={id} name={name} version={version} onClose={() => setOpen(false)} />}
    </>
  );
}

function NewVersionDialog({ id, name, version, onClose }: { id: string; name: string; version: number; onClose: () => void }) {
  const tr = useT();
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function pick(list: FileList | null) {
    const f = list?.[0];
    if (!f) return;
    const err = checkFiles([f], tr);
    setError(err);
    setFile(err ? null : f);
  }

  function submit() {
    if (!file) return;
    const fd = new FormData();
    fd.append("files", file);
    start(async () => {
      const res = await uploadVersion(id, fd);
      if (res.error) return setError(res.error);
      onClose();
      router.refresh();
    });
  }

  const extChanges = file && extensionOf(file.name) !== extensionOf(name);

  return (
    <Modal label={tr("Neue Version hochladen")} onClose={onClose} className="max-w-lg">
      <h2 className="text-lg font-semibold">{tr("Neue Version hochladen")}</h2>
      <p className="mt-1 mb-4 text-sm text-muted">
        {tr("Ersetzt „{name}“ (Version {n}). Name, Ablage, Freigaben und Verknüpfungen bleiben, die bisherige Fassung kommt in den Verlauf.", { name, n: version })}
      </p>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          pick(e.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-8 text-center",
          over ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface-2 hover:border-accent",
          pending && "pointer-events-none opacity-60",
        )}
      >
        <FileUp className="size-7 text-muted" />
        <span className="font-medium break-all">
          {file ? file.name : <>{tr("Datei hierher ziehen oder")}{" "}<span className="text-accent underline">{tr("auswählen")}</span></>}
        </span>
        <span className="text-xs text-muted">
          {file ? tr.bytes(file.size) : <>{tr(ALLOWED_HINT)} {tr("· bis")} {MAX_UPLOAD_MB} MB</>}
        </span>
        <input ref={input} type="file" accept={ACCEPT} className="sr-only" onChange={(e) => pick(e.target.files)} />
      </label>
      {extChanges && (
        <p className="mt-2 text-xs text-muted">{tr("Anderer Dateityp: Die Endung des Namens wird auf .{ext} geändert.", { ext: extensionOf(file.name) })}</p>
      )}
      <ErrorText>{error ?? undefined}</ErrorText>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" onClick={submit} disabled={!file || pending}>
          {pending ? tr("Wird hochgeladen …") : tr("Als Version {n} speichern", { n: version + 1 })}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {tr("Abbrechen")}
        </Button>
      </div>
    </Modal>
  );
}

export type VersionRow = { id: string; version: number; name: string; size: string; uploaded: string; by: string };

/** Verlauf: aktuelle Fassung oben, darunter ältere zum Herunterladen und (mit Bearbeitungsrecht) Wiederherstellen. */
export function VersionHistory({
  id,
  current,
  versions,
  canRestore,
  max,
}: {
  id: string;
  current: Omit<VersionRow, "id">;
  versions: VersionRow[];
  canRestore: boolean;
  max: number;
}) {
  const tr = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ error?: string; message?: string } | null>(null);

  function restore(v: VersionRow) {
    if (!window.confirm(tr("Version {n} wiederherstellen? Die aktuelle Fassung bleibt im Verlauf.", { n: v.version }))) return;
    setBusy(v.id);
    start(async () => {
      const res = await restoreDocumentVersion(id, v.id);
      setMsg(res);
      setBusy(null);
      router.refresh();
    });
  }

  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center gap-2">
        <History className="size-4 text-muted" />
        <h2 className="font-semibold">{tr("Versionen")}</h2>
        <span className="text-xs text-muted">{tr("höchstens {n} ältere werden aufbewahrt", { n: max })}</span>
      </div>
      <ul className="flex flex-col divide-y divide-border text-sm">
        <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
          <span className="font-medium">{tr("Version {n}", { n: current.version })}</span>
          <Badge tone="success">{tr("aktuell")}</Badge>
          <span className="min-w-0 basis-full text-muted sm:basis-auto">
            {current.uploaded} · {current.by} · {current.size}
          </span>
        </li>
        {versions.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <span className="font-medium">{tr("Version {n}", { n: v.version })}</span>
            {v.name !== current.name && <span className="min-w-0 truncate text-muted">{v.name}</span>}
            <span className="min-w-0 basis-full text-muted sm:basis-auto">
              {v.uploaded} · {v.by} · {v.size}
            </span>
            <span className="ml-auto flex gap-1.5">
              <a
                href={`/api/dokumente/${id}/versionen/${v.id}`}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-muted hover:bg-surface-2 hover:text-text"
                aria-label={tr("Version {n} herunterladen", { n: v.version })}
              >
                <Download className="size-4" /> <span className="hidden sm:inline">{tr("Herunterladen")}</span>
              </a>
              {canRestore && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => restore(v)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-60"
                  aria-label={tr("Version {n} wiederherstellen", { n: v.version })}
                >
                  <RotateCcw className={cn("size-4", busy === v.id && "animate-spin")} /> <span className="hidden sm:inline">{tr("Wiederherstellen")}</span>
                </button>
              )}
            </span>
          </li>
        ))}
        {versions.length === 0 && <li className="py-2 text-muted">{tr("Noch keine älteren Versionen. „Neue Version“ ersetzt die Datei und hebt die bisherige hier auf.")}</li>}
      </ul>
      {msg?.error && <ErrorText>{msg.error}</ErrorText>}
      {msg?.message && <p className="mt-2 text-sm text-success">{msg.message}</p>}
    </Card>
  );
}
