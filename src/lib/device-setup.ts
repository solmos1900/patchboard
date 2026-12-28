/** What this device has already set up, so those buttons can be hidden. */
const FACE_ID_KEY = "patchboard-face-id";

export function faceIdIsSetUp(storage: Pick<Storage, "getItem">): boolean {
  try {
    return storage.getItem(FACE_ID_KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberFaceId(storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(FACE_ID_KEY, "1");
  } catch {}
}

/**
 * A browser can forget (Safari and the Home Screen app keep separate storage,
 * and iOS clears it), so a passkey saved on the server also counts.
 */
export async function needsFaceIdSetup(
  storage: Pick<Storage, "getItem">,
  serverHasPasskey: () => Promise<boolean>,
): Promise<boolean> {
  if (faceIdIsSetUp(storage)) return false;
  try {
    return !(await serverHasPasskey());
  } catch {
    return true;
  }
}

/** WebAuthn refuses to register an authenticator that is already registered. */
export function alreadyRegistered(error: unknown): boolean {
  return error instanceof Error && error.name === "InvalidStateError";
}

/** Saving again repairs a server that has lost this device. */
export async function alertsAreOn<S>(
  permission: string,
  current: () => Promise<S | null | undefined>,
  save: (subscription: S) => Promise<boolean>,
): Promise<boolean> {
  if (permission !== "granted") return false;
  const subscription = await current();
  return subscription ? save(subscription) : false;
}

/** The new device list, or null when this subscription is already saved. */
export function upsertSubscription<S extends { endpoint: string }>(
  all: S[],
  sub: S,
): S[] | null {
  const json = JSON.stringify(sub);
  if (all.some((s) => JSON.stringify(s) === json)) return null;
  return [...all.filter((s) => s.endpoint !== sub.endpoint), sub].slice(-10);
}
