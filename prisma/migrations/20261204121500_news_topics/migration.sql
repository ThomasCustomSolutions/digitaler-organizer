-- AlterTable
ALTER TABLE "user" ADD COLUMN "newsTopics" TEXT[] DEFAULT ARRAY['top']::TEXT[];
