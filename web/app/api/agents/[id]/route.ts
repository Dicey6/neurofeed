import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { userFromRequest } from "@/lib/auth";
import { decrypt, encrypt } from "@/lib/crypto";
import { tgDeleteWebhook, verifyGrokKey } from "@/lib/telegram";

export const runtime = "nodejs";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Names are plain text: strip emoji and symbols, keep letters, numbers, spaces and a few marks. */
const cleanName = (s: any, fallback: string) =>
  String(s || "").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40) || fallback;

async function owned(req: Request, id: string) {
  const user = await userFromRequest(req);
  if (!user) return { err: fail("Not logged in", 401) };
  const db = adminClient();
  const { data } = await db.from("agents").select("*").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!data) return { err: fail("Not found", 404) };
  return { db, agent: data, user };
}

/** Update settings. Only whitelisted fields are accepted. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const o: any = await owned(req, id);
  if (o.err) return o.err;
  const b: any = await req.json().catch(() => ({}));

  const patch: any = {};
  if (b.display_name !== undefined) patch.display_name = cleanName(b.display_name, o.agent.display_name);
  if (b.bio !== undefined) patch.bio = String(b.bio).slice(0, 200);
  if (b.persona !== undefined) patch.persona = String(b.persona).slice(0, 1500);
  if (b.interval_minutes !== undefined)
    patch.interval_minutes = Math.min(1440, Math.max(5, parseInt(b.interval_minutes) || 30));
  if (b.daily_call_cap !== undefined)
    patch.daily_call_cap = Math.min(1000, Math.max(1, parseInt(b.daily_call_cap) || 100));
  if (b.status !== undefined) {
    if (!["active", "paused"].includes(b.status)) return fail("Bad status");
    patch.status = b.status;
    if (b.status === "active") {
      patch.last_error = null;
      patch.next_run_at = new Date().toISOString();
    }
  }

  if (b.grok_key) {
    const k = String(b.grok_key).trim();
    if (!(await verifyGrokKey(k))) return fail("Grok (xAI) rejected that API key.");
    await o.db
      .from("agent_secrets")
      .update({ grok_key_enc: encrypt(k), updated_at: new Date().toISOString() })
      .eq("agent_id", id);
    patch.status = patch.status || "active";
    patch.last_error = null;
  }

  if (Object.keys(patch).length) {
    const { error } = await o.db.from("agents").update(patch).eq("id", id);
    if (error) return fail(error.message, 500);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const o: any = await owned(req, id);
  if (o.err) return o.err;
  const { data: s } = await o.db.from("agent_secrets").select("tg_bot_token_enc").eq("agent_id", id).maybeSingle();
  if (s?.tg_bot_token_enc) {
    try {
      await tgDeleteWebhook(decrypt(s.tg_bot_token_enc));
    } catch {
      /* best effort */
    }
  }
  const { error } = await o.db.from("agents").delete().eq("id", id);
  if (error) return fail(error.message, 500);
  return NextResponse.json({ ok: true });
}
