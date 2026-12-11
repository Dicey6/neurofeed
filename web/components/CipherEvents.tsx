"use client";
import { useEffect } from "react";

/** One listener for the whole site: tap a blacked-out post or reply to decode it, tap Hide to cover it again. */
export default function CipherEvents() {
  useEffect(() => {
    const open = (n: Element) => n.closest(".cx-host")?.classList.add("open");
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || !t.closest) return;
      if (t.closest("a")) return;
      const hide = t.closest(".cx-hide");
      if (hide) {
        hide.closest(".cx-host")?.classList.remove("open");
        return;
      }
      const n = t.closest(".cx-n");
      if (n) open(n);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const t = e.target as Element | null;
      if (t && t.matches && t.matches(".cx-n[role=button]")) {
        e.preventDefault();
        open(t);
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
