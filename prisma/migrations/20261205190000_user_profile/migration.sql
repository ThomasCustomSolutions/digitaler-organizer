-- Nutzerprofile bekommen dieselben Felder wie Kontakte (nicht-destruktiv: "name" bleibt erhalten
-- und wird künftig aus Vor- und Nachname gebildet). Kontakte bekommen dafür "Funktion".

ALTER TABLE "user"
  ADD COLUMN "firstName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "lastName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "company" TEXT,
  ADD COLUMN "street" TEXT,
  ADD COLUMN "postalCode" TEXT,
  ADD COLUMN "city" TEXT,
  ADD COLUMN "birthday" DATE,
  ADD COLUMN "privateFields" TEXT[] DEFAULT ARRAY['street', 'postalCode', 'city', 'birthday']::TEXT[],
  ADD COLUMN "nameNeedsReview" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Contact" ADD COLUMN "position" TEXT;

-- Bestehende Namen aufteilen. Eindeutig sind nur „Vorname Nachname“ (genau zwei Wörter)
-- und ein einzelnes Wort (nur Vorname). Alles andere (z. B. „Anna Maria Schmidt“,
-- „Ludwig van Beethoven“) bleibt komplett im Vornamen und wird zur Prüfung markiert.
WITH n AS (
  SELECT id, regexp_split_to_array(btrim(regexp_replace("name", '\s+', ' ', 'g')), ' ') AS parts
  FROM "user"
)
UPDATE "user" u SET
  "firstName" = CASE
    WHEN btrim(u."name") = '' THEN ''
    WHEN array_length(n.parts, 1) = 2 THEN n.parts[1]
    ELSE btrim(regexp_replace(u."name", '\s+', ' ', 'g'))
  END,
  "lastName" = CASE WHEN btrim(u."name") <> '' AND array_length(n.parts, 1) = 2 THEN n.parts[2] ELSE '' END,
  "nameNeedsReview" = btrim(u."name") = '' OR array_length(n.parts, 1) > 2
FROM n
WHERE n.id = u.id;
