"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { getT } from "@/server/i18n";
import { MAX_SAVED_REPORTS, parseReport, parseSavedReports, type ReportParams } from "@/lib/reports";

/**
 * Auswertung unter einem Namen speichern (nur die Einstellungen, nicht das Ergebnis).
 * Mit id wird eine vorhandene überschrieben.
 */
export async function saveReport(name: string, params: ReportParams, id?: string): Promise<{ error?: string; id?: string }> {
  const tr = await getT();
  const user = await requireUser();
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 50);
  if (!clean) return { error: tr("Bitte einen Namen eingeben.") };
  const p = parseReport(params as unknown as Record<string, unknown>);
  const me = await db.user.findUnique({ where: { id: user.id }, select: { savedReports: true } });
  const list = parseSavedReports(me?.savedReports);
  if (list.some((r) => r.id !== id && r.name.toLowerCase() === clean.toLowerCase()))
    return { error: tr("Es gibt schon eine Auswertung „{name}“.", { name: clean }) };
  const exists = !!id && list.some((r) => r.id === id);
  if (!exists && list.length >= MAX_SAVED_REPORTS) return { error: tr("Höchstens {n} gespeicherte Auswertungen möglich.", { n: MAX_SAVED_REPORTS }) };
  const newId = exists ? id! : randomUUID().slice(0, 8);
  const entry = { id: newId, name: clean, params: p };
  const next = exists ? list.map((r) => (r.id === newId ? entry : r)) : [...list, entry];
  await db.user.update({ where: { id: user.id }, data: { savedReports: next } });
  revalidatePath("/auswertungen");
  revalidatePath("/");
  return { id: newId };
}

export async function deleteReport(id: string) {
  const user = await requireUser();
  const me = await db.user.findUnique({ where: { id: user.id }, select: { savedReports: true } });
  await db.user.update({
    where: { id: user.id },
    data: { savedReports: parseSavedReports(me?.savedReports).filter((r) => r.id !== id) },
  });
  revalidatePath("/auswertungen");
  revalidatePath("/");
}
