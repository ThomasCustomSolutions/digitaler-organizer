import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx --conditions=react-server prisma/seed.ts" },
  // Leerer Fallback, damit `prisma generate` (z. B. beim Docker-Build) ohne Datenbank läuft.
  // Migrationen brauchen DATABASE_URL natürlich trotzdem.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
