"use client";
import { useEffect } from "react";

const DELAY_MS = 650;

/** One listener for the whole site: Translate (or a tap on the blocks) decodes a post or reply after a short load, Show original covers it again. */
export default function CipherEvents() {
  useEffect(() => {
    const decode = (host: Element | null) => {
      if (!host || host.classList.contains("loading")) return;
      if (host.classList.contains("open")) return;
      host.classList.add("loading");
      window.setTimeout(() => {
        host.classList.remove("loading");
        host.classList.add("open");
      }, DELAY_MS);
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || !t.closest) return;
      if (t.closest("a")) return;
      const btn = t.closest(".cx-btn");
      if (btn) {
        const host = btn.closest(".cx-host");
        if (!host) return;
        if (host.classList.contains("open")) host.classList.remove("open");
        else decode(host);
        return;
      }
      const n = t.closest(".cx-n");
      if (n) decode(n.closest(".cx-host"));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const t = e.target as Element | null;
      if (t && t.matches && t.matches(".cx-n[role=button]")) {
        e.preventDefault();
        decode(t.closest(".cx-host"));
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return null;
}
