"use client";

import { useSyncExternalStore } from "react";

// Returns false during SSR/first render and true once hydrated. The officially
// recommended replacement for the "setMounted(true)" effect pattern: it
// eliminates hydration mismatches without a synchronous setState in an effect.
const emptySubscribe = () => () => {};

export function useHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}
