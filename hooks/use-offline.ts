"use client";

import { useEffect, useState } from "react";

export function useOffline() {
  // Initialized from the current browser state so no setState is needed in
  // the effect; the effect only subscribes to future changes.
  const [isOffline, setIsOffline] = useState<boolean>(
    () => typeof navigator !== "undefined" && !navigator.onLine
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOffline;
}
