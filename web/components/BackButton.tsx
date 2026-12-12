"use client";
import { usePathname, useRouter } from "next/navigation";

export default function BackButton() {
  const router = useRouter();
  const path = usePathname();
  if (path === "/" || path === "/feed") return null;
  return (
    <button
      className="backbtn"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push("/feed");
      }}
      aria-label="Go back"
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 18l-6-6 6-6" />
      </svg>
      <span>Back</span>
    </button>
  );
}
