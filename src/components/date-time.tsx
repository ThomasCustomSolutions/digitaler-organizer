"use client";

import { useT } from "@/components/i18n-provider";
import { useRef, type ComponentProps } from "react";
import { Input, Select, cn } from "@/components/ui";

/**
 * Datumsfeld. Bewusst ohne min/max: Sonst graut Chrome den „Heute“-Knopf der
 * Datumsauswahl aus, sobald heute außerhalb des Bereichs liegt. Die Prüfung macht
 * der Server. Nach „Löschen“ springt der Fokus zurück auf den Tag, damit man
 * direkt ein neues Datum tippen kann.
 */
export function DateInput({ onChange, className, ...props }: Omit<ComponentProps<"input">, "type" | "min" | "max">) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Input
      ref={ref}
      type="date"
      className={cn("min-w-0", className)}
      onChange={(e) => {
        onChange?.(e);
        if (e.target.value === "") {
          const el = ref.current;
          // Nach dem Schließen der Auswahl: erstes Feld (Tag) fokussieren
          requestAnimationFrame(() => {
            el?.blur();
            el?.focus();
          });
        }
      }}
      {...props}
    />
  );
}

const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

/**
 * Uhrzeit als zwei Auswahllisten (Stunde, Minute in 5er-Schritten) statt der
 * nativen Zeitauswahl, deren Minutenspalte in Chrome je nach Gerät von selbst
 * weiterscrollt. Der Wert wird als „HH:mm“ im versteckten Feld `name` gesendet.
 */
export function TimeSelect({
  name,
  value,
  onChange,
  label,
  className,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
  label: string;
  className?: string;
}) {
  const tr = useT();
  const [h = "00", m = "00"] = value.split(":");
  const minutes = MINUTES.includes(m) ? MINUTES : [...MINUTES, m].sort();
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <input type="hidden" name={name} value={`${h}:${m}`} />
      <Select aria-label={tr("{label}: Stunde", { label })} value={h} onChange={(e) => onChange(`${e.target.value}:${m}`)} className="w-16! shrink-0 pr-5! pl-2!">
        {HOURS.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </Select>
      <span aria-hidden>:</span>
      <Select aria-label={tr("{label}: Minute", { label })} value={m} onChange={(e) => onChange(`${h}:${e.target.value}`)} className="w-16! shrink-0 pr-5! pl-2!">
        {minutes.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </Select>
    </div>
  );
}
