"use client";

import { useT } from "@/components/i18n-provider";
import { useEffect, useState } from "react";
import { DoorOpen } from "lucide-react";
import { Select } from "@/components/ui";
import { roomAvailability } from "@/app/(app)/kalender/actions";
import { format } from "date-fns";

export type RoomOption = { id: string; name: string; capacity: number | null };
type Availability = Awaited<ReturnType<typeof roomAvailability>>;

/**
 * Raumauswahl mit Live-Belegung: Für den gewählten Zeitraum werden belegte Räume
 * markiert und freie Räume als Knöpfe vorgeschlagen.
 */
export function RoomPicker({
  rooms,
  value,
  start,
  end,
  eventId,
  disabled,
}: {
  rooms: RoomOption[];
  value: string;
  start: Date;
  end: Date;
  eventId?: string;
  disabled?: boolean;
}) {
  const tr = useT();
  const [roomId, setRoomId] = useState(value);
  const [avail, setAvail] = useState<Availability | null>(null);
  const startIso = isNaN(start.getTime()) ? "" : start.toISOString();
  const endIso = isNaN(end.getTime()) ? "" : end.toISOString();

  useEffect(() => {
    if (!startIso || !endIso || disabled) return;
    let stale = false;
    const t = setTimeout(() => {
      roomAvailability(startIso, endIso, eventId).then((a) => !stale && setAvail(a));
    }, 250);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [startIso, endIso, eventId, disabled]);

  const busy = new Map((avail ?? []).map((r) => [r.id, r.busy]));
  const free = rooms.filter((r) => avail && (busy.get(r.id)?.length ?? 0) === 0);
  const chosenBusy = roomId ? busy.get(roomId) ?? [] : [];
  const time = (iso: string) => format(new Date(iso), "HH:mm");

  return (
    <div className="flex flex-col gap-1.5">
      <Select name="roomId" value={roomId} onChange={(e) => setRoomId(e.target.value)} disabled={disabled}>
        <option value="">{tr("Kein Raum")}</option>
        {rooms.map((r) => {
          const b = busy.get(r.id) ?? [];
          return (
            <option key={r.id} value={r.id}>
              {r.name}
              {r.capacity ? tr(" ({capacity} Pl.)", { capacity: r.capacity }) : ""}
              {avail ? (b.length ? tr(" – belegt") : tr(" – frei")) : ""}
            </option>
          );
        })}
      </Select>
      {chosenBusy.length > 0 && (
        <p className="text-xs text-danger" role="alert">
          {tr("Belegt:")}{" "}{chosenBusy.map((b) => `${time(b.start)}–${time(b.end)} ${b.title}`).join(", ")}
        </p>
      )}
      {!disabled && avail && (roomId === "" || chosenBusy.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <DoorOpen className="size-3.5" />
          {free.length === 0 ? (
            tr("Zu dieser Zeit ist kein Raum frei.")
          ) : (
            <>
              {tr("Frei:")}{free.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRoomId(r.id)}
                  className="rounded-full bg-success-soft px-2 py-0.5 text-success hover:opacity-80"
                >
                  {r.name}
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
