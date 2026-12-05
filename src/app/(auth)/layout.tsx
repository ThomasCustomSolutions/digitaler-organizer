import { CalendarCheck } from "lucide-react";
import { LocaleSwitcher } from "@/components/locale-switcher";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4">
        <LocaleSwitcher />
      </div>
      <div className="mb-6 flex items-center gap-2 text-lg font-semibold">
        <span className="grid size-9 place-items-center rounded-lg bg-accent text-accent-text">
          <CalendarCheck className="size-5" />
        </span>
        Organizer
      </div>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
