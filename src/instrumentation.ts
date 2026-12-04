export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // Alle Datumsangaben werden in dieser Zeitzone interpretiert und angezeigt
  process.env.TZ ||= "Europe/Berlin";

  // Notfall-Zugang für Admins (siehe src/server/admin-recovery.ts)
  const { applyAdminRecovery } = await import("@/server/admin-recovery");
  await applyAdminRecovery().catch((e) => console.error("[admin-recovery] Fehler", e));

  if (process.env.DISABLE_REMINDER_LOOP === "1") return;
  const { processDueReminders } = await import("@/server/reminders");
  const tick = () => processDueReminders().catch((e) => console.error("[reminders] Fehler", e));
  setInterval(tick, 60_000);
  setTimeout(tick, 5_000);
}
