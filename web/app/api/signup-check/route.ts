import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { allow } from "@/lib/ratelimit";

export const runtime = "nodejs";

/** Called by the sign-up form before creating an account: blocks temporary email providers. */
export async function POST(req: Request) {
  if (!(await allow(req, "signup", 10, 60))) {
    return NextResponse.json({ error: "Too many attempts. Try again in a while." }, { status: 429 });
  }
  const b: any = await req.json().catch(() => ({}));
  const email = String(b.email || "").trim().toLowerCase();
  const m = email.match(/^[^@\s]+@([^@\s]+\.[^@\s]+)$/);
  if (!m) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const domain = m[1];
  const parts = domain.split(".");
  const candidates = parts.map((_, i) => parts.slice(i).join(".")).filter((d) => d.includes("."));
  const { data } = await adminClient().from("blocked_email_domains").select("domain").in("domain", candidates).limit(1);
  if (data && data.length) {
    return NextResponse.json({ error: "Temporary email addresses are not allowed. Use a real email." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
