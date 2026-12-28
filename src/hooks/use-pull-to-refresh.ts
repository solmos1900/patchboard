"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  PULL_REFRESH_THRESHOLD,
  pullDistanceFromDelta,
  shouldTriggerPullRefresh,
} from "@/lib/refresh-client";

export type PullPhase = "idle" | "pulling" | "ready" | "refreshing" | "success";

type Options = {
  /** Runs the same Refresh path as the header button. */
  onRefresh: () => Promise<void>;
  /** Disable while a refresh is already in flight from the button. */
  disabled?: boolean;
  successMessageMs?: number;
};

/**
 * Touch pull-to-refresh at the top of the page.
 * Uses passive listeners so we do not fight iOS/Android overscroll.
 * Activates only when the document is scrolled to the top and the gesture
 * is primarily vertical — normal scrolling stays intact.
 */
export function usePullToRefresh({
  onRefresh,
  disabled = false,
  successMessageMs = 1800,
}: Options) {
  const [phase, setPhase] = useState<PullPhase>("idle");
  const [pullDistance, setPullDistance] = useState(0);
  const startY = useRef<number | null>(null);
  const startX = useRef<number | null>(null);
  const tracking = useRef(false);
  const pulling = useRef(false);
  const pullDistanceRef = useRef(0);
  const phaseRef = useRef<PullPhase>("idle");
  const onRefreshRef = useRef(onRefresh);
  const disabledRef = useRef(disabled);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const updatePullDistance = useCallback((value: number) => {
    pullDistanceRef.current = value;
    setPullDistance(value);
  }, []);

  const runRefresh = useCallback(async () => {
    setPhase("refreshing");
    updatePullDistance(PULL_REFRESH_THRESHOLD);
    try {
      await onRefreshRef.current();
      setPhase("success");
      updatePullDistance(0);
      window.setTimeout(() => {
        setPhase((current) => (current === "success" ? "idle" : current));
      }, successMessageMs);
    } catch {
      setPhase("idle");
      updatePullDistance(0);
    }
  }, [successMessageMs, updatePullDistance]);

  useEffect(() => {
    function atTop(): boolean {
      return (
        (typeof window !== "undefined" ? window.scrollY : 0) <= 1 &&
        (document.documentElement?.scrollTop ?? 0) <= 1 &&
        (document.body?.scrollTop ?? 0) <= 1
      );
    }

    function onTouchStart(event: TouchEvent) {
      if (disabledRef.current) return;
      if (phaseRef.current === "refreshing" || phaseRef.current === "success") {
        return;
      }
      if (!atTop()) {
        tracking.current = false;
        return;
      }
      const touch = event.touches[0];
      if (!touch) return;
      startY.current = touch.clientY;
      startX.current = touch.clientX;
      tracking.current = true;
      pulling.current = false;
    }

    function onTouchMove(event: TouchEvent) {
      if (!tracking.current || startY.current == null || startX.current == null) {
        return;
      }
      if (disabledRef.current) return;
      if (phaseRef.current === "refreshing") return;

      const touch = event.touches[0];
      if (!touch) return;
      const deltaY = touch.clientY - startY.current;
      const deltaX = touch.clientX - startX.current;

      if (!pulling.current) {
        if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 10) {
          tracking.current = false;
          return;
        }
        if (deltaY < 8) return;
        if (!atTop()) {
          tracking.current = false;
          return;
        }
        pulling.current = true;
      }

      if (deltaY <= 0) {
        updatePullDistance(0);
        setPhase("idle");
        return;
      }

      const distance = pullDistanceFromDelta(deltaY);
      updatePullDistance(distance);
      setPhase(shouldTriggerPullRefresh(distance) ? "ready" : "pulling");
    }

    function onTouchEnd() {
      if (!tracking.current) return;
      const distance = pullDistanceRef.current;
      const wasPulling = pulling.current;
      tracking.current = false;
      pulling.current = false;
      startY.current = null;
      startX.current = null;

      if (
        wasPulling &&
        shouldTriggerPullRefresh(distance) &&
        !disabledRef.current &&
        phaseRef.current !== "refreshing"
      ) {
        void runRefresh();
        return;
      }

      if (phaseRef.current !== "refreshing" && phaseRef.current !== "success") {
        updatePullDistance(0);
        setPhase("idle");
      }
    }

    function onTouchCancel() {
      tracking.current = false;
      pulling.current = false;
      startY.current = null;
      startX.current = null;
      if (phaseRef.current !== "refreshing" && phaseRef.current !== "success") {
        updatePullDistance(0);
        setPhase("idle");
      }
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchCancel, { passive: true });

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [runRefresh, updatePullDistance]);

  return {
    phase,
    pullDistance,
    threshold: PULL_REFRESH_THRESHOLD,
    isActive:
      phase === "pulling" ||
      phase === "ready" ||
      phase === "refreshing" ||
      phase === "success",
  };
}
