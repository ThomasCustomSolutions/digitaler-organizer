"use client";

import { useT } from "@/components/i18n-provider";
import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, Send } from "lucide-react";
import { deletePushSubscription, savePushSubscription, sendTestPush } from "./actions";
import { Button } from "@/components/ui";

type State = "loading" | "unsupported" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function PushSettings({ publicKey }: { publicKey: string | null }) {
  const tr = useT();
  const [state, setState] = useState<State>("loading");
  const [info, setInfo] = useState<string>();
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      if (!publicKey || !("serviceWorker" in navigator) || !("PushManager" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      // Abo dieses Geräts erneut beim Server melden: ordnet es dem angemeldeten Nutzer zu
      // (z. B. nach Anmeldung mit einem anderen Konto) und stellt es wieder her, falls es fehlt.
      if (sub) await savePushSubscription(sub.toJSON()).catch(() => {});
      setState(sub ? "on" : "off");
    })();
  }, [publicKey]);

  function enable() {
    start(async () => {
      setInfo(undefined);
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setState(permission === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey!),
      });
      await savePushSubscription(sub.toJSON());
      setState("on");
    });
  }

  function disable() {
    start(async () => {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    });
  }

  function test() {
    start(async () => {
      const { sent } = await sendTestPush();
      setInfo(
        sent === 0 ? tr("Kein Gerät erreicht.") : tr("Test-Nachricht an {sent} {v1} gesendet.", { sent, v1: sent === 1 ? tr("Gerät") : tr("Geräte") }),
      );
    });
  }

  if (state === "loading") return <p className="text-sm text-muted">{tr("Wird geprüft …")}</p>;
  if (state === "unsupported")
    return (
      <p className="text-sm text-muted">
        {publicKey
          ? tr("Dieser Browser unterstützt keine Push-Nachrichten. Auf dem iPhone: Seite zuerst über „Teilen → Zum Home-Bildschirm“ installieren und von dort öffnen.")
          : tr("Push-Nachrichten sind auf dem Server nicht eingerichtet (VAPID-Schlüssel fehlen).")}
      </p>
    );
  if (state === "denied")
    return <p className="text-sm text-muted">{tr("Benachrichtigungen sind im Browser blockiert. Bitte in den Website-Einstellungen erlauben.")}</p>;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        {state === "on"
          ? tr("Dieses Gerät bekommt Erinnerungen zu deinen Terminen.")
          : tr("Aktiviere Benachrichtigungen, damit Termin-Erinnerungen auf diesem Gerät ankommen, auch wenn die App geschlossen ist.")}
      </p>
      <div className="flex flex-wrap gap-2">
        {state === "on" ? (
          <>
            <Button variant="secondary" onClick={test} disabled={pending}>
              <Send className="size-4" /> {tr("Test senden")}</Button>
            <Button variant="ghost" onClick={disable} disabled={pending}>
              <BellOff className="size-4" /> {tr("Deaktivieren")}</Button>
          </>
        ) : (
          <Button onClick={enable} disabled={pending}>
            <Bell className="size-4" /> {tr("Benachrichtigungen aktivieren")}</Button>
        )}
      </div>
      {info && <p className="text-sm text-success">{info}</p>}
    </div>
  );
}
