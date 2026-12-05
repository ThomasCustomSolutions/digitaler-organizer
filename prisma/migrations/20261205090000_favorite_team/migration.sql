-- AlterTable
ALTER TABLE "user" ADD COLUMN     "favoriteTeam" TEXT[] DEFAULT ARRAY[]::TEXT[];
