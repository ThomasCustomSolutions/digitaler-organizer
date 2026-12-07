import "server-only";
import { firstNameOf } from "@/lib/person";
import { createHash, randomBytes } from "node:crypto";
import { ZodError } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { makeT, parseLocale, type Tr } from "@/lib/i18n";
import { API_AREAS, effectivePermissions, type ApiArea, type Perm } from "@/lib/permissions";
import { loginLabel } from "@/lib/login-name";
import type { Actor } from "@/lib/session";

/**
 * Kern der REST-API: Anmeldung per API-Schlüssel (oder Sitzung der App für Export/Import
 * in den Einstellungen), Begrenzung der Anfragen, einheitliche Fehler.
 */

export const KEY_PREFIX = "org_";

export const hashKey = (raw: string) => createHash("sha256").update(raw).digest("hex");

/** Neuer Schlüssel: 32 Zufallsbytes. Gespeichert wird nur der Hash. */
export function generateKey() {
  const raw = KEY_PREFIX + randomBytes(32).toString("base64url");
  return { raw, hash: hashKey(raw), prefix: raw.slice(0, 10) };
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public field?: string,
  ) {
    super(message);
  }
}

export type ApiCtx = {
  /** Nutzer mit seinen Rechten. name enthält den Zusatz „(API: …)“ fürs Aktivitätsprotokoll. */
  actor: Actor;
  userName: string;
  keyName: string | null;
  /** Schlüssel darf schreiben (Sitzung der App: ja) */
  keyCanWrite: boolean;
  tr: Tr;
};

// --- Begrenzung: feste Minutenfenster pro Schlüssel bzw. Nutzer (Speicher des Servers) ---
export const RATE_LIMIT = Number(process.env.API_RATE_LIMIT ?? 120);
const buckets = new Map<string, { start: number; count: number }>();

function rateLimit(id: string) {
  const now = Date.now();
  let b = buckets.get(id);
  if (!b || now - b.start >= 60_000) {
    b = { start: now, count: 0 };
    buckets.set(id, b);
    if (buckets.size > 5000) for (const [k, v] of buckets) if (now - v.start >= 60_000) buckets.delete(k);
  }
  b.count++;
  return { ok: b.count <= RATE_LIMIT, remaining: Math.max(0, RATE_LIMIT - b.count), reset: Math.ceil((b.start + 60_000 - now) / 1000) };
}

function bearer(req: Request) {
  const h = req.headers.get("authorization");
  if (h && /^bearer\s+/i.test(h)) return h.replace(/^bearer\s+/i, "").trim();
  return req.headers.get("x-api-key")?.trim() || null;
}

const userSelect = {
  id: true,
  name: true,
  firstName: true,
  email: true,
  username: true,
  role: true,
  isOwner: true,
  permissions: true,
  customPermissions: true,
  mustChangePassword: true,
  banned: true,
  locale: true,
} as const;

/** Prüft Schlüssel bzw. Sitzung. Wirft ApiError (401/403/429). */
async function authenticate(req: Request): Promise<{ ctx: ApiCtx; limit: ReturnType<typeof rateLimit> }> {
  const lang = new URL(req.url).searchParams.get("lang");
  const raw = bearer(req);
  let user: Awaited<ReturnType<typeof db.user.findUnique<{ where: { id: string }; select: typeof userSelect }>>>;
  let keyName: string | null = null;
  let keyCanWrite = true;
  let limitId: string;

  if (raw) {
    const key = await db.apiKey.findUnique({ where: { hash: hashKey(raw) }, include: { user: { select: userSelect } } });
    const tr = makeT(parseLocale(lang ?? key?.user.locale));
    if (!key || key.revokedAt) throw new ApiError(401, "invalid_key", tr("Ungültiger oder widerrufener API-Schlüssel."));
    if (key.expiresAt && key.expiresAt < new Date()) throw new ApiError(401, "key_expired", tr("Der API-Schlüssel ist abgelaufen."));
    user = key.user;
    keyName = key.name;
    keyCanWrite = key.canWrite;
    limitId = `k:${key.id}`;
    // „Zuletzt benutzt“ höchstens einmal pro Minute schreiben
    if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > 60_000)
      await db.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  } else {
    // Sitzung der App (Export/Import-Knöpfe in den Einstellungen)
    const session = await auth.api.getSession({ headers: req.headers });
    const tr = makeT(parseLocale(lang));
    if (!session)
      throw new ApiError(401, "unauthorized", tr("Bitte einen API-Schlüssel mitschicken (Header „Authorization: Bearer …“)."));
    if (req.method !== "GET" && req.method !== "HEAD") {
      // Schutz vor fremden Seiten: Schreiben mit Sitzung nur von der eigenen Seite
      const origin = req.headers.get("origin");
      const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
      if (!origin || new URL(origin).host !== host) throw new ApiError(403, "forbidden", tr("Anfrage von fremder Seite abgelehnt."));
    }
    user = await db.user.findUnique({ where: { id: session.user.id }, select: userSelect });
    limitId = `s:${session.user.id}`;
  }

  const tr = makeT(parseLocale(lang ?? user?.locale));
  if (!user || user.banned) throw new ApiError(403, "forbidden", tr("Das Konto ist gesperrt."));
  if (user.mustChangePassword)
    throw new ApiError(403, "password_change_required", tr("Bitte zuerst in der App ein eigenes Passwort festlegen."));

  const limit = rateLimit(limitId);
  if (!limit.ok)
    throw Object.assign(new ApiError(429, "rate_limited", tr("Zu viele Anfragen. Bitte in {s} Sekunden erneut versuchen.", { s: limit.reset })), { limit });

  const actor: Actor = {
    id: user.id,
    name: keyName ? `${user.name} (API: ${keyName})` : `${user.name} (${tr("Datenaustausch")})`,
    firstName: firstNameOf(user),
    email: user.email,
    username: user.username,
    loginName: loginLabel(user),
    role: user.role,
    isOwner: user.isOwner,
    perms: effectivePermissions(user),
    mustChangePassword: false,
  };
  return { ctx: { actor, userName: user.name, keyName, keyCanWrite, tr }, limit };
}

/** API-Recht des Bereichs prüfen. Schreiben braucht zusätzlich einen Schlüssel mit Schreibrecht. */
export function requireApi(ctx: ApiCtx, area: ApiArea, level: "lesen" | "schreiben") {
  const { tr } = ctx;
  if (level === "schreiben" && !ctx.keyCanWrite)
    throw new ApiError(403, "read_only_key", tr("Dieser API-Schlüssel darf nur lesen."));
  // Bereiche ohne Schreibrecht (Räume): schreiben dürfen nur Admins
  const writable = API_AREAS.find((a) => a.key === area)?.write;
  const perm = level === "schreiben" && !writable ? `api.${area}.lesen` : `api.${area}.${level}`;
  if (level === "schreiben" && !writable && ctx.actor.role !== "admin")
    throw new ApiError(403, "forbidden", tr("Räume pflegen nur Administratoren."));
  if (!ctx.actor.perms.has(perm as Perm))
    throw new ApiError(
      403,
      "no_api_permission",
      level === "lesen"
        ? tr("Kein API-Recht zum Lesen in diesem Bereich. Ein Admin kann es unter Nutzerverwaltung → Rechte freigeben.")
        : tr("Kein API-Recht zum Schreiben in diesem Bereich. Ein Admin kann es unter Nutzerverwaltung → Rechte freigeben."),
    );
}

/** Normales Datenrecht (z. B. kontakte.anlegen) prüfen. */
export function requirePerm(ctx: ApiCtx, perm: Perm) {
  if (!ctx.actor.perms.has(perm)) throw new ApiError(403, "forbidden", ctx.tr("Keine Berechtigung."));
}

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function errorResponse(e: unknown, tr: Tr) {
  if (e instanceof ApiError) {
    const limit = (e as ApiError & { limit?: { reset: number } }).limit;
    return json(
      { error: { code: e.code, message: e.message, ...(e.field && { field: e.field }) } },
      e.status,
      limit ? { "Retry-After": String(limit.reset), "X-RateLimit-Limit": String(RATE_LIMIT), "X-RateLimit-Remaining": "0" } : undefined,
    );
  }
  if (e instanceof ZodError) {
    const issue = e.issues[0];
    return json({ error: { code: "validation", message: tr(issue.message), field: issue.path.join(".") || undefined } }, 422);
  }
  console.error("[api]", e);
  return json({ error: { code: "server_error", message: tr("Interner Fehler.") } }, 500);
}

/** Hülle für alle Endpunkte: Anmeldung, Begrenzung, CORS-freie JSON-Fehler. */
export function handler<P>(fn: (ctx: ApiCtx, req: Request, params: P) => Promise<Response>) {
  return async (req: Request, context: { params: Promise<P> }) => {
    let tr = makeT(parseLocale(new URL(req.url).searchParams.get("lang")));
    try {
      const { ctx, limit } = await authenticate(req);
      tr = ctx.tr;
      const res = await fn(ctx, req, await context.params);
      res.headers.set("X-RateLimit-Limit", String(RATE_LIMIT));
      res.headers.set("X-RateLimit-Remaining", String(limit.remaining));
      return res;
    } catch (e) {
      return errorResponse(e, tr);
    }
  };
}

/** Request-Body als JSON-Objekt lesen. */
export async function readJson(req: Request, tr: Tr): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError(400, "invalid_json", tr("Der Inhalt ist kein gültiges JSON."));
  }
}

export function pageParams(q: URLSearchParams) {
  const page = Math.max(1, Math.floor(Number(q.get("page")) || 1));
  const pageSize = Math.min(200, Math.max(1, Math.floor(Number(q.get("pageSize")) || 50)));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}
