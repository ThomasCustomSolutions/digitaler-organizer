-- Ordnerbaum für Dokumente, Protokoll-Dokument je Meeting, Kontakt-Schnellfilter,
-- schlankere Termin-Kategorien. Alles ohne Datenverlust.

-- 1) Ordner-Tabelle
CREATE TABLE "Folder" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" TEXT,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Folder_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Folder_ownerId_parentId_idx" ON "Folder"("ownerId", "parentId");
ALTER TABLE "Folder" ADD CONSTRAINT "Folder_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Folder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Folder" ADD CONSTRAINT "Folder_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2) Bisherige Ordnernamen (eine Ebene je Besitzer) werden zu Ordnern der obersten Ebene.
--    Gleiche Namen mit anderer Groß-/Kleinschreibung landen im selben Ordner.
INSERT INTO "Folder" ("id", "name", "ownerId")
SELECT 'fld_' || md5("ownerId" || '|' || lower(min_name)), min_name, "ownerId"
FROM (
  SELECT "ownerId", lower(trim("folder")) AS k, min(trim("folder")) AS min_name
  FROM "Document"
  WHERE trim("folder") <> '' AND "isTemplate" = false
  GROUP BY "ownerId", lower(trim("folder"))
) f;

ALTER TABLE "Folder" ALTER COLUMN "updatedAt" DROP DEFAULT;

ALTER TABLE "Document" ADD COLUMN "folderId" TEXT;
UPDATE "Document" d
SET "folderId" = 'fld_' || md5(d."ownerId" || '|' || lower(f."name"))
FROM "Folder" f
WHERE trim(d."folder") <> '' AND d."isTemplate" = false
  AND f."ownerId" = d."ownerId" AND lower(f."name") = lower(trim(d."folder"));

DROP INDEX IF EXISTS "Document_ownerId_folder_idx";
ALTER TABLE "Document" DROP COLUMN "folder";
CREATE INDEX "Document_ownerId_folderId_idx" ON "Document"("ownerId", "folderId");
ALTER TABLE "Document" ADD CONSTRAINT "Document_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "Folder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 3) Protokoll-Dokument je Meeting-Vorkommen
ALTER TABLE "EventMinutes" ADD COLUMN "documentId" TEXT;
ALTER TABLE "EventMinutes" ADD CONSTRAINT "EventMinutes_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 4) Eigene Schnellfilter für Kontakte
ALTER TABLE "user" ADD COLUMN "contactFilters" JSONB;

-- 5) Kategorien verschlanken: Online, Kunde, Präsenz, Urlaub, Privat
UPDATE "Event" SET "category" = 'praesenz' WHERE "category" IN ('vor_ort', 'intern');
UPDATE "Event" SET "category" = 'urlaub' WHERE "category" = 'frei';
