import { getT } from "@/server/i18n";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarCheck, KeyRound } from "lucide-react";
import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { can, requireUser } from "@/lib/session";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { BottomNav, SideNav } from "@/components/nav";
import { UserMenu } from "@/components/user-menu";
import { HeaderSearch } from "@/components/header-search";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { HelpButton } from "@/components/help-button";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const tr = await getT();
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const sections = {
    aufgaben: can(user, "aufgaben.sehen"),
    kontakte: can(user, "kontakte.sehen"),
    dokumente: can(user, "dokumente.sehen"),
  };
  // Hinweis für Admins: offene Passwort-Anfragen von Konten ohne E-Mail
  const pwRequests = isAdmin ? await db.user.count({ where: { passwordRequestedAt: { not: null } } }) : 0;
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface p-4 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2 px-2 text-lg font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-text">
            <CalendarCheck className="size-[18px]" />
          </span>
          {"Organizer"}</Link>
        <SideNav isAdmin={isAdmin} sections={sections} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-bg px-4 pt-[env(safe-area-inset-top)] md:bg-bg/90 md:backdrop-blur md:justify-end md:px-8">
          <Link href="/" className="flex items-center gap-2 font-semibold md:hidden">
            <span className="grid size-7 place-items-center rounded-lg bg-accent text-accent-text">
              <CalendarCheck className="size-4" />
            </span>
            <span className="sr-only">{"Organizer"}</span>
          </Link>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <Suspense fallback={<div className="h-9 min-w-0 flex-1 md:max-w-md" />}>
              <HeaderSearch />
            </Suspense>
            <LocaleSwitcher />
            <HelpButton />
            <UserMenu name={user.name} email={user.loginName} isAdmin={isAdmin} theme={theme} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 md:px-8 md:pb-10">
          {pwRequests > 0 && (
            <Link
              href="/admin/nutzer"
              className="mb-5 flex items-center gap-2 rounded-lg border border-warning bg-warning-soft px-4 py-2.5 text-sm text-warning hover:underline"
            >
              <KeyRound className="size-4 shrink-0" />
              {pwRequests === 1 ? tr("Eine offene Passwort-Anfrage") : tr("{pwRequests} offene Passwort-Anfragen", { pwRequests })}{tr(": in der Nutzerverwaltung ein Einmal-Passwort setzen.")}</Link>
          )}
          {children}
        </main>
      </div>

      <BottomNav sections={sections} />
    </div>
  );
}
