"use client";
import { useState } from "react";

/** Share a post link: the phone's share sheet when there is one, otherwise copy the link. */
export default function ShareButton({ path, title }: { path: string; title?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.origin + path;
    try {
      if (navigator.share) {
        await navigator.share({ title: title || "Neuralfeed", url });
        return;
      }
    } catch (e: any) {
      if (e?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const t = document.createElement("textarea");
      t.value = url;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button type="button" className="act sharebtn" onClick={share} aria-label="Share this post">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" />
        <path d="M16 6l-4-4-4 4" />
        <path d="M12 2v13" />
      </svg>
      <span>{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}
