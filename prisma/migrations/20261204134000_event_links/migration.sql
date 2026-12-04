-- AlterTable
ALTER TABLE "user" ADD COLUMN     "calendarToken" TEXT;

-- CreateTable
CREATE TABLE "_EventContacts" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_EventContacts_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_EventDocuments" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_EventDocuments_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_EventContacts_B_index" ON "_EventContacts"("B");

-- CreateIndex
CREATE INDEX "_EventDocuments_B_index" ON "_EventDocuments"("B");

-- CreateIndex
CREATE UNIQUE INDEX "user_calendarToken_key" ON "user"("calendarToken");

-- AddForeignKey
ALTER TABLE "_EventContacts" ADD CONSTRAINT "_EventContacts_A_fkey" FOREIGN KEY ("A") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EventContacts" ADD CONSTRAINT "_EventContacts_B_fkey" FOREIGN KEY ("B") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EventDocuments" ADD CONSTRAINT "_EventDocuments_A_fkey" FOREIGN KEY ("A") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EventDocuments" ADD CONSTRAINT "_EventDocuments_B_fkey" FOREIGN KEY ("B") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

