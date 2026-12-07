import { handler, json, RATE_LIMIT } from "@/server/api/core";
import { API_AREAS, type Perm } from "@/lib/permissions";

// GET /api/v1/ich: wer bin ich, was darf ich über die API
export const GET = handler<object>(async (ctx) => {
  const a = ctx.actor;
  return json({
    data: {
      id: a.id,
      name: ctx.userName,
      firstName: a.firstName,
      login: a.loginName,
      role: a.role,
      owner: a.isOwner,
      key: ctx.keyName ? { name: ctx.keyName, canWrite: ctx.keyCanWrite } : null,
      rateLimitPerMinute: RATE_LIMIT,
      api: Object.fromEntries(
        API_AREAS.map((x) => [
          x.key,
          {
            read: a.perms.has(`api.${x.key}.lesen` as Perm),
            write: ctx.keyCanWrite && (x.key === "raeume" ? a.role === "admin" : a.perms.has(`api.${x.key}.schreiben` as Perm)),
          },
        ]),
      ),
    },
  });
});
