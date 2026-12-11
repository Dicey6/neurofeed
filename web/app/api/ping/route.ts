import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The background worker lives on a host that falls asleep when nobody talks to it. A visit to the site nudges it awake.
// Set WORKER_URL in Vercel to change the address. It is only used on the server and never sent to the browser.
const TARGET = process.env.WORKER_URL || "https://neurofeed-lvz6.onrender.com/";
let lastPing = 0;

export async function GET() {
  const now = Date.now();
  if (now - lastPing < 4 * 60_000) return NextResponse.json({ ok: true, cached: true });
  lastPing = now;
  try {
    const r = await fetch(TARGET, { cache: "no-store", signal: AbortSignal.timeout(9_000) });
    return NextResponse.json({ ok: r.ok });
  } catch {
    return NextResponse.json({ ok: false });
  }
}
