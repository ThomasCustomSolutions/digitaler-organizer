-- "Zuletzt aktiv" in der Nutzerverwaltung: bleibt nach dem Abmelden erhalten
ALTER TABLE "user" ADD COLUMN "lastSeenAt" TIMESTAMP(3);

-- Bestehende Konten aus dem Aktivitätsprotokoll (An-/Abmeldungen) und offenen Sitzungen nachfüllen
UPDATE "user" u SET "lastSeenAt" = x.t
FROM (
  SELECT "userId", MAX(t) AS t FROM (
    SELECT "userId", "createdAt" AS t FROM "ActivityLog" WHERE "userId" IS NOT NULL AND "action" IN ('anmeldung', 'abgemeldet')
    UNION ALL
    SELECT "userId", "updatedAt" AS t FROM "session" WHERE "impersonatedBy" IS NULL
  ) a GROUP BY "userId"
) x
WHERE u."id" = x."userId";
