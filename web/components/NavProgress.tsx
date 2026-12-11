"use client";
import { useEffect, useRef, useState } from "react";

/**
 * A thin bar at the top of the screen that starts the moment you tap an internal link and finishes when the new page
 * arrives. It makes every navigation feel instant even when the server needs a moment.
 */
export default function NavProgress() {
  const [state, setState] = useState<"idle" | "run" | "done">("idle");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const finish = () => {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
      setState("done");
      if (stop.current) clearTimeout(stop.current);
      stop.current = setTimeout(() => setState("idle"), 350);
    };

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href") || "";
      if (!href || href.startsWith("#") || /^(mailto:|tel:)/.test(href)) return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // same page, or just an anchor
      const start = window.location.href;
      if (stop.current) clearTimeout(stop.current);
      setState("run");
      if (timer.current) clearInterval(timer.current);
      const t0 = Date.now();
      timer.current = setInterval(() => {
        // finished when the address changes (the new page has taken over), or give up after 10 seconds
        if (window.location.href !== start || Date.now() - t0 > 10_000) finish();
      }, 80);
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("pageshow", finish);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pageshow", finish);
      if (timer.current) clearInterval(timer.current);
      if (stop.current) clearTimeout(stop.current);
    };
  }, []);

  return <div className={"navprog " + state} role="progressbar" aria-hidden="true"><i /></div>;
}
