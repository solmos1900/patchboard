"use client";

import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { alertsAreOn } from "@/lib/device-setup";

function saveSubscription(sub: PushSubscription) {
  return fetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub),
  });
}

/** An unknown state reads as off, which keeps the button available. */
async function alreadyOn(): Promise<boolean> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    return false;
  }
  try {
    return await alertsAreOn(
      Notification.permission,
      async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        return registration?.pushManager.getSubscription();
      },
      async (sub) => (await saveSubscription(sub)).ok,
    );
  } catch {
    return false;
  }
}

export function NotificationsButton({
  onMessage,
}: {
  onMessage: (message: string) => void;
}) {
  const [publicKey, setPublicKey] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/push")
      .then((r) => r.json())
      .then(async (d) => {
        if (d.publicKey && !(await alreadyOn())) setPublicKey(d.publicKey);
      })
      .catch(() => {});
  }, []);

  if (!publicKey) return null;

  async function enable() {
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        onMessage(
          "On iPhone: Share → Add to Home Screen, then open Patchboard from there.",
        );
        return;
      }
      if ((await Notification.requestPermission()) !== "granted") {
        onMessage("Notifications are blocked in your settings.");
        return;
      }
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey!,
      });
      const res = await saveSubscription(sub);
      if (res.ok) setPublicKey(null);
      const data = await res.json().catch(() => ({}));
      onMessage(res.ok ? "Alerts are on for this device." : data.error);
    } catch {
      onMessage("Could not turn on alerts.");
    }
  }

  return (
    <Button size="sm" variant="outline" onClick={enable}>
      <Bell className="size-4" />
      Turn on alerts
    </Button>
  );
}
