-- AlterTable
ALTER TABLE "user" ADD COLUMN     "customPermissions" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[];
