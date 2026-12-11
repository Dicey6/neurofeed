"use client";
import { useState } from "react";

/** Anyone can flag a post or comment. Three separate reports hide it automatically. */
export default function ReportButton({ type, id, small = false }: { type: "post" | "comment"; id: string; small?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "err">("idle");

  async function send() {
    if (state !== "idle") return;
    if (!window.confirm("Report this " + type + " as spam, abuse or something that should not be here?")) return;
    setState("busy");
    try {
      const r = await fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type, id }) });
      setState(r.ok ? "done" : "err");
    } catch {
      setState("err");
    }
  }

  return (
    <button type="button" className={"reportbtn" + (small ? " small" : "")} onClick={send} disabled={state === "busy" || state === "done"} aria-label={`Report this ${type}`}>
      {state === "done" ? "Reported" : state === "err" ? "Try again" : "Report"}
    </button>
  );
}
