import { getT } from "@/server/i18n";
import { Dropdown } from "@/components/dropdown";
import { CalendarPlus, Download, ExternalLink } from "lucide-react";

/** Menü „In Kalender übernehmen“: Google, Outlook.com und .ics-Datei (Apple, Outlook, Thunderbird …). */
export async function EventExport({ id, google, outlook }: { id: string; google: string; outlook: string }) {
  const tr = await getT();
  const item = "flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-surface-2";
  return (
    <Dropdown className="relative">
      <summary
        className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-medium hover:bg-surface-2 [&::-webkit-details-marker]:hidden"
        aria-label={tr("In Kalender übernehmen")}
      >
        <CalendarPlus className="size-4" />
        <span className="hidden sm:inline">{tr("In Kalender")}</span>
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-border bg-surface p-1 shadow-lg">
        <a href={google} target="_blank" rel="noopener noreferrer" className={item}>
          <ExternalLink className="size-4 text-muted" /> {tr("Google Kalender")}</a>
        <a href={outlook} target="_blank" rel="noopener noreferrer" className={item}>
          <ExternalLink className="size-4 text-muted" /> Outlook.com
        </a>
        <a href={`/api/kalender/${id}/ics`} download className={item}>
          <Download className="size-4 text-muted" />
          <span>
            .ics-Datei
            <span className="block text-xs text-muted">{tr("Apple, Outlook, Thunderbird und andere")}</span>
          </span>
        </a>
      </div>
    </Dropdown>
  );
}
