"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Aufklappmenü auf Basis von <details> (funktioniert auch ohne JavaScript).
 * Mit JavaScript schließt es sich nach der Auswahl eines Eintrags, bei einem
 * Klick daneben, mit Escape und beim Seitenwechsel.
 */
export function Dropdown({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    ref.current?.removeAttribute("open");
  }, [pathname]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const close = () => el.removeAttribute("open");
    const onDown = (e: PointerEvent) => {
      if (el.open && !el.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && el.open) {
        e.preventDefault();
        close();
        el.querySelector("summary")?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element;
      if (t.closest("summary")) return;
      // Eintrag gewählt (Link oder Knopf): Menü zu
      if (t.closest("a, button")) setTimeout(close, 0);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    el.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      el.removeEventListener("click", onClick);
    };
  }, []);

  return (
    <details ref={ref} className={className}>
      {children}
    </details>
  );
}
