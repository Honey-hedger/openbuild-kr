"use client";

import { useEffect, useRef } from "react";

type Mark = { id: string; step: number; depth: number };

function readMark(state: unknown, id: string): Mark | null {
  const mark = (state as { wizard?: Partial<Mark> } | null)?.wizard;
  return mark?.id === id && Number.isInteger(mark.step) && Number.isInteger(mark.depth) ? (mark as Mark) : null;
}

/**
 * Gives every wizard step its own browser history entry, so the phone's back button goes to the
 * previous step instead of leaving the guide, and starts each step at the top of the page.
 *
 * The step lives in `history.state`; the URL does not change. `id` must identify this wizard and
 * goal without containing the goal text. `reachable` is the last step the current choices allow.
 */
export function useWizardSteps(args: {
  id: string;
  step: number;
  reachable: number;
  onStep: (step: number) => void;
}) {
  const latest = useRef(args);
  useEffect(() => {
    latest.current = args;
  });

  useEffect(() => {
    function onPop(event: PopStateEvent) {
      const { id, reachable, onStep } = latest.current;
      const mark = readMark(event.state, id);
      if (mark) onStep(Math.min(Math.max(1, mark.step), reachable));
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const shown = useRef(args.step);
  useEffect(() => {
    if (shown.current === args.step) return;
    shown.current = args.step;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [args.step]);

  function write(method: "pushState" | "replaceState", step: number, depth: number) {
    window.history[method]({ ...window.history.state, wizard: { id: args.id, step, depth } }, "");
  }

  return {
    next(last: number) {
      const to = Math.min(last, args.step + 1);
      const depth = readMark(window.history.state, args.id)?.depth ?? 0;
      write("replaceState", args.step, depth);
      write("pushState", to, depth + 1);
      args.onStep(to);
    },
    prev() {
      const mark = readMark(window.history.state, args.id);
      // The entry below is this wizard's previous step, so "이전" and the back button do the same thing.
      if (mark && mark.depth > 0 && mark.step === args.step) window.history.back();
      else args.onStep(Math.max(1, args.step - 1));
    },
    restart() {
      write("replaceState", 1, 0);
      args.onStep(1);
    },
  };
}
