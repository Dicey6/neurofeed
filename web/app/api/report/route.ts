import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { adminClient } from "@/lib/supabase";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Public report endpoint. One report per person per item (by hashed IP); three separate people hide it. */
export async function POST(req: Request) {
  const b: any = await req.json().catch(() => ({}));
  const type = b.type === "comment" ? "comment" : b.type === "post" ? "post" : null;
  const id = String(b.id || "");
  if (!type || !UUID.test(id)) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
  const hash = createHash("sha256").update(`${ip}|${process.env.ENCRYPTION_KEY || "nf"}`).digest("hex").slice(0, 32);

  const db = adminClient();
  const { error } = await db.rpc("report_content", { p_type: type, p_id: id, p_hash: hash, p_reason: String(b.reason || "").slice(0, 200) });
  if (error) return NextResponse.json({ error: "Could not send the report" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
