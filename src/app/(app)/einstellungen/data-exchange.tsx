"use client";

import { useT } from "@/components/i18n-provider";
import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { buttonClass } from "@/components/ui";

export type ExchangeArea = { key: string; title: string; read: boolean; write: boolean; upload?: boolean };

type Result = { created: number; updated: number; failed: number; results: { row: number; status: string; error?: string }[] };

/** Export (CSV/JSON) und Import je Bereich über die REST-API, angemeldet mit der Sitzung der App. */
export function DataExchange({ areas }: { areas: ExchangeArea[] }) {
  const tr = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ area: string; text: string; error?: boolean; details?: string[] } | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  async function upload(area: ExchangeArea, files: FileList | null) {
    if (!files?.length) return;
    setBusy(area.key);
    setMsg(null);
    const body = new FormData();
    // Dokumente: Dateien direkt hochladen; sonst eine CSV-/JSON-Datei
    if (area.upload && ![...files].every((f) => /\.(csv|json)$/i.test(f.name))) for (const f of files) body.append("files", f);
    else body.append("file", files[0]);
    try {
      const res = await fetch(`/api/v1/${area.key}/import?lang=${tr.locale}`, { method: "POST", body });
      const data = await res.json();
      if (!res.ok) setMsg({ area: area.key, text: data.error?.message ?? tr("Import fehlgeschlagen."), error: true });
      else {
        const r = data as Result;
        setMsg({
          area: area.key,
          text: tr("{created} neu, {updated} aktualisiert, {failed} Fehler", { created: r.created, updated: r.updated, failed: r.failed }),
          error: r.failed > 0,
          details: r.results.filter((x) => x.status === "error").slice(0, 5).map((x) => tr("Zeile {row}: {error}", { row: x.row, error: x.error ?? "" })),
        });
      }
    } catch {
      setMsg({ area: area.key, text: tr("Import fehlgeschlagen."), error: true });
    } finally {
      setBusy(null);
      const el = inputs.current[area.key];
      if (el) el.value = "";
    }
  }

  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {areas.map((a) => (
        <li key={a.key} className="flex flex-col gap-2 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-32 flex-1 font-medium">{tr(a.title)}</span>
            <a href={`/api/v1/${a.key}/export?format=csv`} className={buttonClass("secondary", "sm")} download>
              <Download className="size-4" /> CSV
            </a>
            <a href={`/api/v1/${a.key}/export?format=json`} className={buttonClass("secondary", "sm")} download>
              <Download className="size-4" /> JSON
            </a>
            {a.write && (
              <label className={buttonClass("secondary", "sm") + (busy ? " pointer-events-none opacity-50" : " cursor-pointer")}>
                <Upload className="size-4" /> {busy === a.key ? tr("Wird importiert …") : tr("Importieren")}
                <input
                  ref={(el) => {
                    inputs.current[a.key] = el;
                  }}
                  type="file"
                  className="sr-only"
                  multiple={a.upload}
                  accept={a.upload ? undefined : ".csv,.json,text/csv,application/json"}
                  onChange={(e) => upload(a, e.currentTarget.files)}
                />
              </label>
            )}
          </div>
          {msg?.area === a.key && (
            <div className={msg.error ? "text-sm text-danger" : "text-sm text-success"} role="status">
              {msg.text}
              {msg.details?.map((d) => (
                <div key={d} className="text-xs">
                  {d}
                </div>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
