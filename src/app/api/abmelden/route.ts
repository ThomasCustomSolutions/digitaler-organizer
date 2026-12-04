import { auth } from "@/lib/auth";
import { logActivity } from "@/server/activity";

export const dynamic = "force-dynamic";

/**
 * Abmelden als normales Formular (POST, volle Seitennavigation), nicht als Server Action:
 * Nach einem Deploy hat ein offener Tab sonst veraltete Action-IDs und der erste Klick scheitert.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? url.host;
  if (origin && new URL(origin).host !== host) return new Response("Ungültige Anfrage", { status: 403 });

  const session = await auth.api.getSession({ headers: req.headers });
  const res = new Response(null, { status: 303, headers: { Location: "/login" } });
  if (session) {
    const { headers } = await auth.api.signOut({ headers: req.headers, returnHeaders: true });
    for (const c of headers.getSetCookie()) res.headers.append("Set-Cookie", c);
    await logActivity({ actor: session.user, action: "abgemeldet", area: "konto", title: "Abmeldung" });
  }
  return res;
}
