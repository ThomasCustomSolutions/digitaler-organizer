import "server-only";
import { db } from "@/lib/db";
import { effectivePermissions } from "@/lib/permissions";
import { canSee, canSeeEvent } from "@/server/access";

/** iCalendar (RFC 5545) für das Kalender-Abo. */

const RRULE: Record<string, string> = {
  taeglich: "FREQ=DAILY",
  woechentlich: "FREQ=WEEKLY",
  zweiwoechentlich: "FREQ=WEEKLY;INTERVAL=2",
  monatlich: "FREQ=MONTHLY",
  jaehrlich: "FREQ=YEARLY",
};

const pad = (n: number) => String(n).padStart(2, "0");
const utc = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
/** Ortszeit (Server-Zeitzone, Standard Europe/Berlin), damit Serien die Sommerzeit richtig mitmachen */
const local = (d: Date) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
const TZID = process.env.TZ || "Europe/Berlin";
/** Zeitzonen-Definition für Mitteleuropa (MEZ/MESZ) */
const VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  `TZID:${TZID}`,
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:MESZ",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:MEZ",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];
/** Kalendertag in lokaler Zeit (Server-Zeitzone) */
const day = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const nextDay = (d: Date) => day(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
const text = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Zeilen nach 75 Bytes umbrechen (Fortsetzung beginnt mit Leerzeichen), ohne UTF-8-Zeichen zu zerteilen. */
function fold(line: string) {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > 75) {
      out.push(cur);
      cur = " ";
      bytes = 1;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n");
}

export async function calendarFeed(token: string, origin: string) {
  const host = new URL(origin).host;
  const u = await db.user.findUnique({
    where: { calendarToken: token },
    select: { id: true, name: true, role: true, permissions: true, customPermissions: true, banned: true },
  });
  if (!u || u.banned) return null;
  const actor = { id: u.id, perms: effectivePermissions(u) };

  const since = new Date(Date.now() - 180 * 24 * 3600 * 1000);
  const [events, contacts] = await Promise.all([
    db.event.findMany({
      where: {
        AND: [
          canSeeEvent(actor),
          {
            OR: [
              { end: { gte: since } },
              { recurrence: { not: null }, OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: since } }] },
            ],
          },
        ],
      },
      orderBy: { start: "asc" },
    }),
    actor.perms.has("kontakte.sehen")
      ? db.contact.findMany({
          where: { AND: [canSee(actor, "kontakte"), { birthday: { not: null } }] },
          select: { id: true, firstName: true, lastName: true, birthday: true, updatedAt: true },
        })
      : [],
  ]);

  const now = utc(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Organizer//Kalender-Abo//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${text(`Organizer (${u.name})`)}`,
    "X-WR-TIMEZONE:Europe/Berlin",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...VTIMEZONE,
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id}@${host}`,
      `DTSTAMP:${now}`,
      `LAST-MODIFIED:${utc(e.updatedAt)}`,
      ...(e.allDay
        ? [`DTSTART;VALUE=DATE:${day(e.start)}`, `DTEND;VALUE=DATE:${nextDay(e.end)}`]
        : [`DTSTART;TZID=${TZID}:${local(e.start)}`, `DTEND;TZID=${TZID}:${local(e.end)}`]),
      `SUMMARY:${text(e.title)}`,
    );
    if (e.location) lines.push(`LOCATION:${text(e.location)}`);
    if (e.description) lines.push(`DESCRIPTION:${text(e.description)}`);
    lines.push(`URL:${origin}/kalender/${e.id}`, `CLASS:${e.isPublic ? "PUBLIC" : "PRIVATE"}`);
    if (e.recurrence && RRULE[e.recurrence]) {
      const until = e.recurrenceUntil ? `;UNTIL=${e.allDay ? day(e.recurrenceUntil) : utc(e.recurrenceUntil)}` : "";
      lines.push(`RRULE:${RRULE[e.recurrence]}${until}`);
    }
    if (e.reminderMinutes !== null) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${text(e.title)}`,
        `TRIGGER:-PT${e.reminderMinutes}M`,
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }
  for (const c of contacts) {
    const b = c.birthday!;
    const year = b.getUTCFullYear() > 1900 ? b.getUTCFullYear() : 2000;
    const start = new Date(year, b.getUTCMonth(), b.getUTCDate());
    lines.push(
      "BEGIN:VEVENT",
      `UID:geburtstag-${c.id}@${host}`,
      `DTSTAMP:${now}`,
      `LAST-MODIFIED:${utc(c.updatedAt)}`,
      `DTSTART;VALUE=DATE:${day(start)}`,
      `DTEND;VALUE=DATE:${nextDay(start)}`,
      "RRULE:FREQ=YEARLY",
      `SUMMARY:${text(`🎂 ${c.firstName} ${c.lastName}`.trim())}`,
      "TRANSP:TRANSPARENT",
      "CATEGORIES:Geburtstag",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
