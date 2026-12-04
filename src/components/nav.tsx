"use client";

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
} from "lucide-react";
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

const guestItems = mainItems.filter((i) => i.href === "/" || i.href === "/kalender");

export function SideNav({ isAdmin, isGuest = false }: { isAdmin: boolean; isGuest?: boolean }) {
  const pathname = usePathname();
  const extra = [
    { href: "/einstellungen", label: "Einstellungen", icon: Settings },
    ...(isAdmin ? [{ href: "/admin/nutzer", label: "Nutzerverwaltung", icon: ShieldCheck }] : []),
  ];
  const render = (items: typeof mainItems) =>
    items.map(({ href, label, icon: Icon }) => (
      <Link
        key={href}
        href={href}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
          isActive(pathname, href)
            ? "bg-accent-soft text-accent"
            : "text-muted hover:bg-surface-2 hover:text-text",
        )}
      >
        <Icon className="size-[18px]" />
        {label}
      </Link>
    ));
  return (
    <nav className="flex flex-1 flex-col gap-1">
      {render(isGuest ? guestItems : mainItems)}
      <div className="my-3 border-t border-border" />
      {render(extra)}
    </nav>
  );
}

export function BottomNav({ isGuest = false }: { isGuest?: boolean }) {
  const pathname = usePathname();
  const items = isGuest ? [...guestItems, { href: "/einstellungen", label: "Einstellungen", icon: Settings }] : mainItems;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className={cn("grid", isGuest ? "grid-cols-3" : "grid-cols-5")}>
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
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
