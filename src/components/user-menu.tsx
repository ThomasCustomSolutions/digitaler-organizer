"use client";

import { useT } from "@/components/i18n-provider";
import { Dropdown } from "@/components/dropdown";
import Link from "next/link";
import { ChartLine, History, LogOut, Settings, ShieldCheck, Sparkles } from "lucide-react";
import { ChangelogNewDot } from "@/components/changelog-seen";
import { APP_VERSION } from "@/lib/changelog";
import { ThemeSwitcher } from "@/components/theme-switcher";
import type { Theme } from "@/lib/theme";

export function Avatar({ name, className = "size-8 text-sm" }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent ${className}`}
    >
      {initials || "?"}
    </span>
  );
}

/** Nutzer-Menü als natives <details>, funktioniert ohne JavaScript. */
export function UserMenu({
  name,
  email,
  isAdmin,
  theme,
}: {
  name: string;
  email: string;
  isAdmin: boolean;
  theme: Theme;
}) {
  const tr = useT();
  return (
    <Dropdown className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg p-1 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
        <Avatar name={name} />
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-border bg-surface p-1 shadow-lg">
        <div className="px-3 py-2">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="truncate text-xs text-muted">{email}</p>
        </div>
        <div className="px-2 pb-2">
          <ThemeSwitcher current={theme} compact />
        </div>
        <div className="my-1 border-t border-border" />
        <Link href="/auswertungen" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-surface-2">
          <ChartLine className="size-4" /> {tr("Auswertungen")}</Link>
        <Link href="/einstellungen" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-surface-2">
          <Settings className="size-4" /> {tr("Einstellungen")}</Link>
        <Link href="/changelog" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-surface-2">
          <Sparkles className="size-4" /> {tr("Changelog")}
          <span className="text-xs text-muted">{APP_VERSION}</span>
          <ChangelogNewDot version={APP_VERSION} />
        </Link>
        {isAdmin && (
          <Link
            href="/admin/nutzer"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"
          >
            <ShieldCheck className="size-4" /> {tr("Nutzerverwaltung")}</Link>
        )}
        {isAdmin && (
          <Link
            href="/admin/protokoll"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"
          >
            <History className="size-4" /> {tr("Protokoll")}</Link>
        )}
        <form action="/api/abmelden" method="post">
          <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-surface-2">
            <LogOut className="size-4" /> {tr("Abmelden")}</button>
        </form>
      </div>
    </Dropdown>
  );
}
