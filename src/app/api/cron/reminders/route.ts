import { processDueReminders } from "@/server/reminders";

// Für externe Zeitplan-Dienste (z. B. cron-job.org) alle 5 Minuten aufrufen:
//   GET /api/cron/reminders  mit Header  Authorization: Bearer <CRON_SECRET>
// oder als Query-Parameter ?key=<CRON_SECRET>, falls der Dienst keine Header kann.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const url = new URL(request.url);
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? url.searchParams.get("key");
  if (!secret || given !== secret) return new Response("Unauthorized", { status: 401 });

  const result = await processDueReminders();
  return Response.json(result);
}
