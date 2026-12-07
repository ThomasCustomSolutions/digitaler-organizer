-- Übersicht für Admins: Schalter „Nur ich / Alles“ für die Aufgaben-Kacheln und den Aufgaben-Bereich
ALTER TABLE "user" ADD COLUMN "dashboardScope" TEXT NOT NULL DEFAULT 'ich';
