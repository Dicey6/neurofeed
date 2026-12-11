"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-runs the server page every N seconds so tables and stats stay current. */
export default function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, seconds * 1000);
    return () => clearInterval(t);
  }, [seconds, router]);
  return null;
}
