-- AlterTable
ALTER TABLE "Event" ADD COLUMN "recurrence" TEXT,
ADD COLUMN "recurrenceUntil" TIMESTAMP(3);
