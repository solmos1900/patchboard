"use client";

import { ExternalLink, MessageSquareText, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useState, useTransition } from "react";
import { useOnReturn } from "@/hooks/use-on-return";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { post } from "@/lib/client-api";

/** Posts one action to an item and reloads it from GitHub. */
export function useItemAction(url: string) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(
    null,
  );

  useOnReturn(useCallback(() => router.refresh(), [router]));

  async function run(body: unknown, success: string): Promise<boolean> {
    setSending(true);
    setMessage(null);
    try {
      await post(url, body);
      setMessage({ text: success, bad: false });
      startRefresh(() => router.refresh());
      return true;
    } catch (error) {
      setMessage({
        text: error instanceof Error ? error.message : "Something went wrong",
        bad: true,
      });
      return false;
    } finally {
      setSending(false);
    }
  }
  return { run, busy: sending || refreshing, message };
}

export type ItemAction = ReturnType<typeof useItemAction>;

export function ActionMessage({ message }: Pick<ItemAction, "message">) {
  if (!message) return null;
  return (
    <p
      role={message.bad ? "alert" : "status"}
      className={
        message.bad ? "text-sm text-red-700" : "text-sm font-medium text-teal-800"
      }
    >
      {message.text}
    </p>
  );
}

/** Blue, because it leaves this page rather than changing anything. */
export function VisitLink({
  url,
  children,
}: {
  url: string | null;
  children: ReactNode;
}) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonVariants({ variant: "visit", size: "touch" })}
    >
      <ExternalLink />
      {children}
    </a>
  );
}

const CONFIRM_LOOK = {
  default: "default",
  caution: "caution",
  destructive: "destructive-solid",
} as const;

/** Needs a second tap, for things that can't simply be tapped back. */
export function ConfirmButton({
  label,
  icon,
  confirmLabel,
  detail,
  onConfirm,
  busy,
  variant = "default",
}: {
  label: string;
  icon: ReactNode;
  confirmLabel: string;
  /** What the second tap will do. */
  detail: string;
  onConfirm: () => void;
  busy: boolean;
  variant?: keyof typeof CONFIRM_LOOK;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button
        disabled={busy}
        variant={variant}
        size="touch"
        onClick={() => setAsking(true)}
      >
        {icon}
        {label}
      </Button>
    );
  }
  return (
    <div className="space-y-3 rounded-xl border border-slate-300 bg-white p-3">
      <p role="status" className="text-sm text-slate-800">
        {detail}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="touch" onClick={() => setAsking(false)}>
          Cancel
        </Button>
        <Button
          disabled={busy}
          variant={CONFIRM_LOOK[variant]}
          size="touch"
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}

export function ChangesForm({
  action,
  success,
  label = "Ask for changes",
  prompt = "What should change?",
}: {
  action: ItemAction;
  success: string;
  label?: string;
  prompt?: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (!open) {
    return (
      <Button
        variant="outline"
        size="touch"
        disabled={action.busy}
        onClick={() => setOpen(true)}
      >
        <MessageSquareText />
        {label}
      </Button>
    );
  }
  return (
    <form
      className="space-y-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await action.run({ action: "changes", comment: text }, success)) {
          setText("");
          setOpen(false);
        }
      }}
    >
      <Textarea
        aria-label={prompt}
        placeholder={prompt}
        autoFocus
        rows={4}
        maxLength={8000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="bg-white text-base"
      />
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          size="touch"
          onClick={() => setOpen(false)}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="touch"
          disabled={action.busy || !text.trim()}
        >
          <Send />
          Send
        </Button>
      </div>
    </form>
  );
}
