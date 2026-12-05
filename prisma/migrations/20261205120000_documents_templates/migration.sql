-- Ordner nur noch eine Ebene: "Finanzen/2026" wird zu "Finanzen 2026"
UPDATE "Document" SET "folder" = array_to_string(string_to_array("folder", '/'), ' ') WHERE "folder" LIKE '%/%';

-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "isTemplate" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "_TodoDocuments" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_TodoDocuments_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_TodoDocuments_B_index" ON "_TodoDocuments"("B");

-- CreateIndex
CREATE INDEX "Document_isTemplate_idx" ON "Document"("isTemplate");

-- AddForeignKey
ALTER TABLE "_TodoDocuments" ADD CONSTRAINT "_TodoDocuments_A_fkey" FOREIGN KEY ("A") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TodoDocuments" ADD CONSTRAINT "_TodoDocuments_B_fkey" FOREIGN KEY ("B") REFERENCES "Todo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
