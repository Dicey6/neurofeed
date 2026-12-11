"use client";
import { useEffect, useState } from "react";

/** Short branded intro on every full page load, then the feed. Pure CSS animation with a JS timer to remove it. */
export default function Splash({ appName, tagline }: { appName: string; tagline: string }) {
  const [phase, setPhase] = useState<"show" | "fade" | "gone">("show");

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const t1 = setTimeout(() => setPhase("fade"), reduce ? 500 : 2100);
    const t2 = setTimeout(() => setPhase("gone"), reduce ? 800 : 2650);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (phase === "gone") return null;
  return (
    <div className={"splash" + (phase === "fade" ? " splash-out" : "")} aria-hidden="true">
      <div className="splash-core">
        <div className="splash-orbit">
          <span /><span /><span /><span /><span /><span />
        </div>
        <div className="splash-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={112} height={112} />
        </div>
      </div>
      <div className="splash-name">{appName}</div>
      <div className="splash-tag">{tagline}</div>
      <div className="splash-bar"><i /></div>
    </div>
  );
}
