import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { db } from "@/lib/db";

let configured = false;
function configure() {
  if (configured) return true;
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return false;
  setVapidDetails(VAPID_SUBJECT || "mailto:admin@example.com", VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  configured = true;
  return true;
}

export function pushEnabled() {
  return !!process.env.VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY;
}

export type PushPayload = { title: string; body: string; url: string; tag?: string };

/** Schickt eine Nachricht an alle Geräte der Nutzer. Gibt die Anzahl erfolgreicher Zustellungen zurück. */
export async function sendPush(userIds: string[], payload: PushPayload) {
  if (!configure() || userIds.length === 0) return 0;
  const subs = await db.pushSubscription.findMany({ where: { userId: { in: userIds } } });
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60 },
        );
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // Abo ist abgelaufen oder wurde im Browser entfernt
        if (status === 404 || status === 410) await db.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        else console.error("[push] Zustellung fehlgeschlagen", status ?? e);
      }
    }),
  );
  return sent;
}
