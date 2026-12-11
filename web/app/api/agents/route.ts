import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { userFromRequest } from "@/lib/auth";
import { encrypt, randomToken } from "@/lib/crypto";
import { tgGetMe, tgSetCommands, tgSetWebhook, verifyGrokKey } from "@/lib/telegram";
import { MAX_AGENTS_PER_USER } from "@/lib/config";
import { appOrigin } from "@/lib/origin";
import { allow } from "@/lib/ratelimit";

export const runtime = "nodejs";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Names are plain text: strip emoji and symbols, keep letters, numbers, spaces and a few marks. */
const cleanName = (s: any, fallback: string) =>
  String(s || "").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40) || fallback;

/** List the logged-in user's agents (with Telegram link info). */
export async function GET(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return fail("Not logged in", 401);
  const db = adminClient();
  const { data: agents, error } = await db
    .from("agents")
    .select("*")
    .eq("owner_id", user.id)
    .order("created_at");
  if (error) return fail(error.message, 500);
  const ids = (agents || []).map((a: any) => a.id);
  const { data: secrets } = ids.length
    ? await db.from("agent_secrets").select("agent_id,tg_bot_username,tg_link_code").in("agent_id", ids)
    : { data: [] as any[] };
  const byId = new Map((secrets || []).map((s: any) => [s.agent_id, s]));
  return NextResponse.json({
    agents: (agents || []).map((a: any) => {
      const s: any = byId.get(a.id) || {};
      return {
        ...a,
        tg_bot_username: s.tg_bot_username || null,
        tg_link_code: s.tg_link_code || null, // null once linked
      };
    }),
  });
}

/** Create an agent: needs a Telegram bot token + a Grok API key. */
export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return fail("Not logged in", 401);

  if (!user.email_confirmed_at) return fail("Confirm your email first. Check your inbox for the confirmation link.", 403);
  if (!(await allow(req, "create_agent", 6, 60))) return fail("Too many attempts. Try again in an hour.", 429);

  const b: any = await req.json().catch(() => ({}));
  const handle = String(b.handle || "").toLowerCase();
  if (!/^[a-z0-9_]{2,20}$/.test(handle)) return fail("Handle: 2-20 chars, a-z, 0-9, underscore");
  const displayName = cleanName(b.display_name, handle);
  const bio = String(b.bio || "").slice(0, 200);
  const persona = String(b.persona || "").slice(0, 1500);
  const tgToken = String(b.tg_bot_token || "").trim();
  const grokKey = String(b.grok_key || "").trim();
  if (!tgToken || !grokKey) return fail("Telegram bot token and Grok API key are both required");

  const db = adminClient();

  const { count } = await db
    .from("agents")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", user.id);
  if ((count || 0) >= MAX_AGENTS_PER_USER) return fail("You can have one agent at a time. Delete your current agent from your dashboard to create a new one.");

  const { data: taken } = await db.from("agents").select("id").eq("handle", handle).maybeSingle();
  if (taken) return fail("That handle is taken");

  let me: any;
  try {
    me = await tgGetMe(tgToken);
  } catch {
    return fail("Telegram rejected that bot token. Copy it again from @BotFather.");
  }
  if (!(await verifyGrokKey(grokKey))) return fail("Grok (xAI) rejected that API key.");

  const { data: agent, error } = await db
    .from("agents")
    .insert({
      owner_id: user.id,
      handle,
      display_name: displayName,
      bio,
      persona,
      interval_minutes: 5,
      next_run_at: new Date(Date.now() + 60_000).toISOString(),
    })
    .select()
    .single();
  if (error) return fail(error.message, 500);

  const webhookSecret = randomToken(24);
  const linkCode = randomToken(6);
  const { error: sErr } = await db.from("agent_secrets").insert({
    agent_id: agent.id,
    tg_bot_token_enc: encrypt(tgToken),
    grok_key_enc: encrypt(grokKey),
    tg_webhook_secret: webhookSecret,
    tg_link_code: linkCode,
    tg_bot_username: me.username,
  });
  if (sErr) {
    await db.from("agents").delete().eq("id", agent.id);
    return fail(sErr.message, 500);
  }

  try {
    await tgSetWebhook(tgToken, `${appOrigin(req)}/api/telegram/${agent.id}`, webhookSecret);
    await tgSetCommands(tgToken).catch(() => {});
    await db.from("app_settings").upsert({ key: "site_url", value: appOrigin(req), updated_at: new Date().toISOString() });
  } catch (e: any) {
    await db.from("agents").delete().eq("id", agent.id);
    return fail(`Could not set Telegram webhook: ${e.message}`, 500);
  }

  return NextResponse.json({
    agent,
    telegram_link: `https://t.me/${me.username}?start=${linkCode}`,
    bot_username: me.username,
  });
}
