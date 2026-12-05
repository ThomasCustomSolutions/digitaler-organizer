-- Kalender-Ausbau: Kategorien, Meeting-Link, Protokolle, Räume, ausgeblendete Termine
ALTER TABLE "user" ADD COLUMN "hiddenEvents" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Event" ADD COLUMN "category" TEXT,
ADD COLUMN "meetingUrl" TEXT,
ADD COLUMN "needsMinutes" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "roomId" TEXT;

CREATE TABLE "EventMinutes" (
    "eventId" TEXT NOT NULL,
    "occurrence" TIMESTAMP(3) NOT NULL,
    "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doneBy" TEXT NOT NULL,
    CONSTRAINT "EventMinutes_pkey" PRIMARY KEY ("eventId","occurrence")
);

CREATE TABLE "Room" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Room_name_key" ON "Room"("name");
CREATE INDEX "Event_roomId_start_idx" ON "Event"("roomId", "start");

ALTER TABLE "EventMinutes" ADD CONSTRAINT "EventMinutes_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Event" ADD CONSTRAINT "Event_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;
