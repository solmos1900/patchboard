"use client";

import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  alreadyRegistered,
  needsFaceIdSetup,
  rememberFaceId,
} from "@/lib/device-setup";

async function ceremony<O>(
  url: string,
  run: (options: O) => Promise<unknown>,
): Promise<void> {
  const options = await fetch(url).then(async (r) => {
    const data = await r.json();
    if (!r.ok) throw new Error(data.error);
    return data as O;
  });
  const response = await run(options);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(response),
  });
  if (!res.ok) throw new Error((await res.json()).error);
}

export function PasskeyLogin({ onSignedIn }: { onSignedIn: () => void }) {
  const [available, setAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!browserSupportsWebAuthn()) return;
    fetch("/api/auth/passkey/login")
      .then((r) => setAvailable(r.ok))
      .catch(() => {});
  }, []);

  if (!available) return null;

  async function signIn() {
    setError(null);
    try {
      await ceremony("/api/auth/passkey/login", (optionsJSON: never) =>
        startAuthentication({ optionsJSON }),
      );
      rememberFaceId(localStorage);
      onSignedIn();
    } catch {
      setError("Face ID sign-in failed. Use your password.");
    }
  }

  return (
    <div className="mb-4 space-y-2">
      <Button type="button" variant="outline" size="touch" onClick={signIn}>
        Sign in with Face ID
      </Button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

export function PasskeySetup({
  onMessage,
}: {
  onMessage: (message: string) => void;
}) {
  // Hidden until the browser has been checked, so it never flashes.
  const [needed, setNeeded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // The sign-in options answer OK only when a passkey is saved.
    needsFaceIdSetup(window.localStorage, () =>
      fetch("/api/auth/passkey/login").then((r) => r.ok),
    ).then((value) => {
      if (!cancelled) setNeeded(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function done(message: string) {
    rememberFaceId(localStorage);
    setNeeded(false);
    onMessage(message);
  }

  async function setUp() {
    try {
      await ceremony("/api/auth/passkey/register", (optionsJSON: never) =>
        startRegistration({ optionsJSON }),
      );
      done("Face ID is set up for this device.");
    } catch (error) {
      if (alreadyRegistered(error)) {
        done("Face ID is already set up on this device.");
        return;
      }
      onMessage(
        error instanceof Error && error.name !== "NotAllowedError"
          ? error.message
          : "Face ID setup was cancelled.",
      );
    }
  }

  if (!needed) return null;

  return (
    <Button size="sm" variant="outline" onClick={setUp}>
      Set up Face ID
    </Button>
  );
}
