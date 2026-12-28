import { useEffect } from "react";

/** Run when you come back to the app, e.g. after tapping an alert. */
export function useOnReturn(run: () => void) {
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [run]);
}
