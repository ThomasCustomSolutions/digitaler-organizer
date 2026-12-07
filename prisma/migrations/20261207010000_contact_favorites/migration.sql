-- Favoriten pro Nutzer statt als Merkmal am Kontakt (vorher sah z. B. ein Admin die Favoriten anderer)
CREATE TABLE "ContactFavorite" (
    "contactId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactFavorite_pkey" PRIMARY KEY ("contactId","userId")
);

CREATE INDEX "ContactFavorite_userId_idx" ON "ContactFavorite"("userId");

ALTER TABLE "ContactFavorite" ADD CONSTRAINT "ContactFavorite_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContactFavorite" ADD CONSTRAINT "ContactFavorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bisherige Favoriten gehören dem Besitzer des Kontakts
INSERT INTO "ContactFavorite" ("contactId", "userId") SELECT "id", "ownerId" FROM "Contact" WHERE "favorite" = true;

ALTER TABLE "Contact" DROP COLUMN "favorite";
