-- AlterTable
ALTER TABLE "Todo" ADD COLUMN     "position" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "TodoListTrash" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "deletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TodoListTrash_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TodoListTrash_ownerId_idx" ON "TodoListTrash"("ownerId");

-- AddForeignKey
ALTER TABLE "TodoListTrash" ADD CONSTRAINT "TodoListTrash_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
