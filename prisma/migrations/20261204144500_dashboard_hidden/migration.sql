-- AlterTable
ALTER TABLE "user" ADD COLUMN     "dashboardHidden" TEXT[] DEFAULT ARRAY[]::TEXT[];

