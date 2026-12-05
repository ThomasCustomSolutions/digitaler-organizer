"use client";

import { useT } from "@/components/i18n-provider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  CheckSquare,
  FileText,
  LayoutDashboard,
  Settings,
  Users,
  ShieldCheck,
  History,
  ChartLine,
  Sparkles,
} from "lucide-react";
import { ChangelogNewDot } from "@/components/changelog-seen";
import { APP_VERSION } from "@/lib/changelog";
import { cn } from "@/components/ui";

const mainItems = [
  { href: "/", label: "Übersicht", icon: LayoutDashboard },
  { href: "/kalender", label: "Kalender", icon: CalendarDays },
  { href: "/aufgaben", label: "Aufgaben", icon: CheckSquare },
  { href: "/kontakte", label: "Kontakte", icon: Users },
  { href: "/dokumente", label: "Dokumente", icon: FileText },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

/** Welche Bereiche der Nutzer sehen darf (Übersicht und Kalender sind immer da). */
export type Sections = { aufgaben: boolean; kontakte: boolean; dokumente: boolean };

const visibleItems = (s: Sections) =>
  mainItems.filter((i) => {
    const key = i.href.slice(1) as keyof Sections;
    return !(key in s) || s[key];
  });

export function SideNav({ isAdmin, sections }: { isAdmin: boolean; sections: Sections }) {
  const tr = useT();
  const pathname = usePathname();
  const extra = [
    { href: "/auswertungen", label: tr("Auswertungen"), icon: ChartLine },
    { href: "/einstellungen", label: tr("Einstellungen"), icon: Settings },
    { href: "/changelog", label: tr("Changelog"), icon: Sparkles },
    ...(isAdmin
      ? [
          { href: "/admin/nutzer", label: tr("Nutzerverwaltung"), icon: ShieldCheck },
          { href: "/admin/protokoll", label: tr("Protokoll"), icon: History },
        ]
      : []),
  ];
  const render = (items: typeof mainItems) =>
    items.map(({ href, label, icon: Icon }) => (
      <Link
        key={href}
        href={href}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
          isActive(pathname, href) ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-text",
        )}
      >
        <Icon className="size-[18px]" />
        {tr(label)}
        {href === "/changelog" && <ChangelogNewDot version={APP_VERSION} />}
      </Link>
    ));
  return (
    <nav className="flex flex-1 flex-col gap-1">
      {render(visibleItems(sections))}
      <div className="my-3 border-t border-border" />
      {render(extra)}
      <Link href="/changelog" className="mt-auto px-3 pt-3 text-xs text-muted hover:text-text">
        {tr("Version {v}", { v: APP_VERSION })}
      </Link>
    </nav>
  );
}

export function BottomNav({ sections }: { sections: Sections }) {
  const tr = useT();
  const pathname = usePathname();
  const visible = visibleItems(sections);
  // Bei weniger Bereichen ist Platz für die Einstellungen
  const items =
    visible.length < 5 ? [...visible, { href: "/einstellungen", label: tr("Einstellungen"), icon: Settings }] : visible;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className={cn(
                "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
                isActive(pathname, href) ? "text-accent" : "text-muted",
              )}
            >
              <Icon className="size-5" />
              {tr(label)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
