import "server-only";

import {
  sendNotification,
  setVapidDetails,
  type PushSubscription,
} from "web-push";
import { blobEnabled, readJson, writeJson } from "./blob-json";
import { upsertSubscription } from "./device-setup";
import type { Alert } from "./github-events";

const PATH = "patchboard/push-subscriptions.json";

export function pushPublicKey(): string | null {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
  return blobEnabled() && VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY
    ? VAPID_PUBLIC_KEY
    : null;
}

/** True when the device was not already saved. */
export async function addSubscription(sub: PushSubscription): Promise<boolean> {
  const all = await readJson<PushSubscription[]>(PATH, []);
  const next = upsertSubscription(all, sub);
  if (next) await writeJson(PATH, next);
  return next !== null;
}

export async function sendAlert(alert: Alert): Promise<number> {
  const publicKey = pushPublicKey();
  if (!publicKey) return 0;
  setVapidDetails(
    // Push services want a contact address; Vercel provides the site's own.
    `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "github.com"}`,
    publicKey,
    process.env.VAPID_PRIVATE_KEY!,
  );
  const all = await readJson<PushSubscription[]>(PATH, []);
  const gone = new Set<string>();
  let sent = 0;
  await Promise.all(
    all.map(async (sub) => {
      try {
        await sendNotification(sub, JSON.stringify(alert));
        sent++;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.add(sub.endpoint);
        else console.warn(`[patchboard] push failed: ${status ?? "network"}`);
      }
    }),
  );
  if (gone.size) {
    await writeJson(PATH, all.filter((s) => !gone.has(s.endpoint)));
  }
  return sent;
}
