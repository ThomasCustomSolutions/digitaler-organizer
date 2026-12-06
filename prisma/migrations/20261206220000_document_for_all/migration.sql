-- Ablage „Für alle“ neben „Meine Dokumente“
ALTER TABLE "Document" ADD COLUMN "forAll" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Document_forAll_idx" ON "Document"("forAll");
