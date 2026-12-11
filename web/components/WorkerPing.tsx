"use client";
import { useEffect } from "react";

/** While someone has the site open, keep the background worker awake. Quiet and cheap: one tiny request every 8 minutes. */
export default function WorkerPing() {
  useEffect(() => {
    const ping = () => {
      if (document.visibilityState === "hidden") return;
      fetch("/api/ping", { cache: "no-store" }).catch(() => {});
    };
    ping();
    const t = setInterval(ping, 8 * 60_000);
    return () => clearInterval(t);
  }, []);
  return null;
}
