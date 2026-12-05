-- Aufgaben: letzte Ansicht und Spaltenbreiten pro Nutzer
ALTER TABLE "user" ADD COLUMN "todoView" TEXT NOT NULL DEFAULT 'liste';
ALTER TABLE "user" ADD COLUMN "todoColumns" JSONB;
