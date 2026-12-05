import "server-only";
import { subHours } from "date-fns";
import { db } from "@/lib/db";
import { makeT, parseLocale } from "@/lib/i18n";
import { sendPush } from "@/server/push";
import { nextReminderAt, occurrenceForReminder } from "@/lib/recurrence";

/**
 * Verschickt fällige Termin-Erinnerungen. Wird jede Minute aufgerufen
 * (instrumentation.ts) und zusätzlich über /api/cron/reminders, damit es auch
 * auf Hostern funktioniert, die die App bei Inaktivität schlafen legen.
 * Erinnerungen, die älter als 6 Stunden sind, werden verworfen statt nachgeholt.
 */
export async function processDueReminders(now = new Date()) {
  // Serien, deren Erinnerung verpasst wurde (z. B. App schlief), auf das nächste Vorkommen setzen
  const stale = await db.event.findMany({
    where: { recurrence: { not: null }, reminderAt: { lt: subHours(now, 6) } },
    take: 100,
  });
  for (const e of stale) {
    await db.event.update({ where: { id: e.id }, data: { reminderAt: nextReminderAt(e, now), reminderSentAt: null } });
  }

  const due = await db.event.findMany({
    where: { reminderAt: { lte: now, gte: subHours(now, 6) }, reminderSentAt: null },
    include: { shares: { select: { userId: true } } },
    take: 100,
  });

  let delivered = 0;
  for (const e of due) {
    // Atomar als versendet markieren, damit parallele Läufe nicht doppelt senden
    const claimed = await db.event.updateMany({ where: { id: e.id, reminderSentAt: null }, data: { reminderSentAt: now } });
    if (claimed.count === 0) continue;

    // Bei Serien: das betroffene Vorkommen nennen und die nächste Erinnerung planen
    const occ = occurrenceForReminder(e, e.reminderAt!);
    if (e.recurrence) {
      await db.event.update({
        where: { id: e.id },
        data: { reminderAt: nextReminderAt(e, e.reminderAt!), reminderSentAt: null },
      });
    }

    // Text in der Sprache des jeweiligen Empfängers
    const recipients = await db.user.findMany({
      where: { id: { in: [e.ownerId, ...e.shares.map((s) => s.userId)] } },
      select: { id: true, locale: true },
    });
    for (const locale of new Set(recipients.map((r) => parseLocale(r.locale)))) {
      const tr = makeT(locale);
      const when = e.allDay
        ? tr("{date} (ganztägig)", { date: tr.fmt(occ.start, "EEEE, d. MMMM") })
        : tr("{date} Uhr", { date: tr.fmt(occ.start, "EEEE, d. MMMM, HH:mm") });
      delivered += await sendPush(
        recipients.filter((r) => parseLocale(r.locale) === locale).map((r) => r.id),
        {
          title: tr("Erinnerung: {title}", { title: e.title }),
          body: [when, e.location].filter(Boolean).join(" · "),
          url: `/kalender/${e.id}`,
          tag: `event-${e.id}-${occ.start.getTime()}`,
        },
      );
    }
  }
  return { due: due.length, delivered };
}
