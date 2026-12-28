"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasskeyLogin } from "@/components/passkey-buttons";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const configError = searchParams.get("error") === "missing_password";

  function enter() {
    const next = searchParams.get("next") || "/";
    // Same-site paths only.
    router.replace(/^\/(?![\/\\])/.test(next) ? next : "/");
    router.refresh();
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || "Login failed");
          return;
        }
        enter();
      } catch {
        setError("Network error — try again.");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {configError && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Set <code className="font-mono text-xs">DASHBOARD_PASSWORD</code> in
          the environment before deploying.
        </p>
      )}
      <PasskeyLogin onSignedIn={enter} />
      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Dashboard password"
          required
          className="bg-white"
        />
      </div>
      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      <Button
        type="submit"
        size="touch"
        disabled={pending || !password}
      >
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
