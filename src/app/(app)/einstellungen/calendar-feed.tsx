"use client";

import { useT } from "@/components/i18n-provider";
import { useState } from "react";
import { CalendarPlus, Check, Copy, RefreshCw, X } from "lucide-react";
import { Button, buttonClass, Input } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { setCalendarFeed } from "./actions";

export function CalendarFeed({ url }: { url: string | null }) {
  const tr = useT();
  const [copied, setCopied] = useState(false);
  if (!url) {
    return (
      <form action={setCalendarFeed.bind(null, true)}>
        <Button variant="secondary">
          <CalendarPlus className="size-4" /> {tr("Abo-Link erstellen")}</Button>
      </form>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Input
          readOnly
          value={url}
          aria-label={tr("Abo-Link")}
          onFocus={(e) => e.currentTarget.select()}
          className="font-mono text-xs"
        />
        <Button
          type="button"
          variant="secondary"
          aria-label={tr("Link kopieren")}
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={url.replace(/^https?:/, "webcal:")} className={buttonClass("secondary", "sm")}>
          <CalendarPlus className="size-4" /> {tr("In Kalender-App öffnen")}</a>
        <form action={setCalendarFeed.bind(null, true)}>
          <ConfirmButton
            confirm={tr("Neuen Link erzeugen? Der alte funktioniert dann nicht mehr.")}
            variant="ghost"
            size="sm"
          >
            <RefreshCw className="size-4" /> {tr("Neuer Link")}</ConfirmButton>
        </form>
        <form action={setCalendarFeed.bind(null, false)}>
          <ConfirmButton confirm={tr("Abo beenden? Der Link funktioniert dann nicht mehr.")} variant="ghost" size="sm">
            <X className="size-4" /> {tr("Abo beenden")}</ConfirmButton>
        </form>
      </div>
    </div>
  );
}
