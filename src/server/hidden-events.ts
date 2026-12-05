import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";

/** Prisma-Bedingung: ohne die Termine, die der Nutzer ausgeblendet hat. */
export const notHidden = cache(async (userId: string) => {
  const u = await db.user.findUnique({ where: { id: userId }, select: { hiddenEvents: true } });
  return u?.hiddenEvents.length ? { id: { notIn: u.hiddenEvents } } : {};
});
