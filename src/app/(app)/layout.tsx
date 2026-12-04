import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { cookies } from "next/headers";
import { can, requireUser } from "@/lib/session";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { BottomNav, SideNav } from "@/components/nav";
import { UserMenu } from "@/components/user-menu";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const sections = {
    aufgaben: can(user, "aufgaben.sehen"),
    kontakte: can(user, "kontakte.sehen"),
    dokumente: can(user, "dokumente.sehen"),
  };
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface p-4 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2 px-2 text-lg font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-text">
            <CalendarCheck className="size-[18px]" />
          </span>
          Organizer
        </Link>
        <SideNav isAdmin={isAdmin} sections={sections} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-bg/90 px-4 pt-[env(safe-area-inset-top)] backdrop-blur md:justify-end md:px-8">
          <Link href="/" className="flex items-center gap-2 font-semibold md:hidden">
            <span className="grid size-7 place-items-center rounded-lg bg-accent text-accent-text">
              <CalendarCheck className="size-4" />
            </span>
            Organizer
          </Link>
          <UserMenu name={user.name} email={user.loginName} isAdmin={isAdmin} theme={theme} />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 md:px-8 md:pb-10">
          {children}
        </main>
      </div>

      <BottomNav sections={sections} />
    </div>
  );
}
