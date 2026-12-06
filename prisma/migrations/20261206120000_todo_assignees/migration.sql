-- Aufgaben können mehreren Personen zugewiesen werden.
-- Bisherige Einzelzuweisung (Todo.assigneeId) wird ohne Datenverlust übernommen.

-- CreateTable
CREATE TABLE "TodoAssignee" (
    "todoId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "TodoAssignee_pkey" PRIMARY KEY ("todoId","userId")
);

-- CreateIndex
CREATE INDEX "TodoAssignee_userId_idx" ON "TodoAssignee"("userId");

-- AddForeignKey
ALTER TABLE "TodoAssignee" ADD CONSTRAINT "TodoAssignee_todoId_fkey" FOREIGN KEY ("todoId") REFERENCES "Todo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TodoAssignee" ADD CONSTRAINT "TodoAssignee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Daten übernehmen
INSERT INTO "TodoAssignee" ("todoId", "userId")
SELECT "id", "assigneeId" FROM "Todo" WHERE "assigneeId" IS NOT NULL;

-- Alte Spalte entfernen
ALTER TABLE "Todo" DROP CONSTRAINT "Todo_assigneeId_fkey";
DROP INDEX "Todo_assigneeId_idx";
ALTER TABLE "Todo" DROP COLUMN "assigneeId";
