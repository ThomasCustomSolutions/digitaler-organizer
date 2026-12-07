-- Eigentümer-Konto: genau ein Admin, den andere Admins nicht antasten können
ALTER TABLE "user" ADD COLUMN "isOwner" BOOLEAN NOT NULL DEFAULT false;

-- Höchstens ein Eigentümer
CREATE UNIQUE INDEX "user_single_owner" ON "user" ("isOwner") WHERE "isOwner";

-- Eigentümer wird das älteste Admin-Konto (das aus der Ersteinrichtung)
UPDATE "user" SET "isOwner" = true, "banned" = false, "banReason" = NULL, "banExpires" = NULL
WHERE "id" = (SELECT "id" FROM "user" WHERE "role" = 'admin' ORDER BY "createdAt" ASC LIMIT 1);
