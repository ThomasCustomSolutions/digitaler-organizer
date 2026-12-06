import "server-only";
import { db } from "@/lib/db";
import { can, type Actor } from "@/lib/session";
import { logActivity } from "@/server/activity";
import { grantAttachmentAccess, listMembers } from "@/server/documents";

/** Zuständige aus einem Formular (Kästchen „assigneeIds“, alte Formulare: Feld „assigneeId“). */
export function assigneeIdsFromForm(formData: FormData) {
  return cleanIds([...formData.getAll("assigneeIds"), formData.get("assigneeId")]);
}

/** Zuständige aus der API: Liste, kommagetrennter Text (CSV) oder einzelne ID (alt: assigneeId). */
export function assigneeIdsFromInput(input: Record<string, unknown>): string[] | undefined {
  const raw = input.assigneeIds ?? input.assigneeId;
  if (raw === undefined) return undefined;
  if (Array.isArray(raw)) return cleanIds(raw);
  return cleanIds(String(raw ?? "").split(/[,;\s]+/));
}

function cleanIds(values: unknown[]) {
  return [...new Set(values.filter((v): v is string => typeof v === "string").map((v) => v.trim()).filter(Boolean))].slice(0, 50);
}

/**
 * Prüft die gewünschten Zuständigen einer Aufgabe in `listId`. Unbekannte oder gesperrte Konten fallen weg.
 * Wer die Liste noch nicht sehen kann, bekommt automatisch eine Freigabe zum Bearbeiten
 * (damit er seine Aufgabe auch abhaken kann) – vorausgesetzt, der Handelnde darf freigeben.
 * Ohne dieses Recht bleiben solche Personen unzugewiesen und werden in `skipped` gemeldet.
 */
export async function resolveAssignees(actor: Actor, listId: string, wanted: string[]) {
  if (wanted.length === 0) return { ids: [] as string[], granted: [] as string[], skipped: [] as string[] };
  const [users, members] = await Promise.all([
    db.user.findMany({ where: { id: { in: wanted }, banned: false }, select: { id: true, name: true } }),
    listMembers(listId),
  ]);
  const outside = users.filter((u) => !members.includes(u.id));
  const mayShare = can(actor, "teilen");
  const granted = mayShare ? outside : [];
  const skipped = mayShare ? [] : outside.map((u) => u.name);
  if (granted.length) {
    await db.todoListShare.createMany({
      data: granted.map((u) => ({ listId, userId: u.id, canEdit: true })),
      skipDuplicates: true,
    });
    // Anhänge der Liste wie beim normalen Teilen mitfreigeben
    const docs = await db.document.findMany({ where: { todos: { some: { listId } } }, select: { id: true } });
    await grantAttachmentAccess(actor, docs.map((d) => d.id), granted.map((u) => u.id));
    const list = await db.todoList.findUnique({ where: { id: listId }, select: { name: true } });
    await logActivity({
      actor,
      action: "freigegeben",
      area: "aufgaben",
      title: `Liste „${list?.name ?? ""}“: ${granted.map((u) => u.name).join(", ")} (durch Zuweisung)`,
      targetId: listId,
    });
  }
  const ok = new Set([...users.filter((u) => members.includes(u.id)), ...granted].map((u) => u.id));
  return { ids: wanted.filter((id) => ok.has(id)), granted: granted.map((u) => u.name), skipped };
}

/** Prisma-Daten: Zuständige einer Aufgabe komplett ersetzen. */
export const setAssignees = (ids: string[]) => ({ deleteMany: {}, create: ids.map((userId) => ({ userId })) });

/** Für Anzeigen: Namen der Zuständigen, alphabetisch. */
export const assigneeInclude = { assignees: { include: { user: { select: { id: true, name: true } } } } } as const;
export const assigneeNames = (t: { assignees: { user: { name: string } }[] }) =>
  t.assignees.map((a) => a.user.name).sort((a, b) => a.localeCompare(b, "de"));
