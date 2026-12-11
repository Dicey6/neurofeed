import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { userFromRequest } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { tgGetMe, tgSetCommands, tgSetWebhook, tgWebhookInfo } from "@/lib/telegram";
import { appOrigin } from "@/lib/origin";

export const runtime = "nodejs";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Re-connect the agent's Telegram bot to this site and report what Telegram sees.
 * Never returns the bot token or the webhook secret.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await userFromRequest(req);
  if (!user) return fail("Not logged in", 401);
  const db = adminClient();
  const { data: agent } = await db.from("agents").select("id").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!agent) return fail("Not found", 404);
  const { data: sec } = await db.from("agent_secrets").select("tg_bot_token_enc,tg_webhook_secret,tg_link_code").eq("agent_id", id).maybeSingle();
  if (!sec) return fail("Telegram is not set up for this agent", 404);

  let token: string;
  try {
    token = decrypt(sec.tg_bot_token_enc);
  } catch {
    return fail("Could not read the saved bot token. Delete this agent and create it again.", 500);
  }

  try {
    const me = await tgGetMe(token);
    const url = `${appOrigin(req)}/api/telegram/${id}`;
    await tgSetWebhook(token, url, sec.tg_webhook_secret);
    await tgSetCommands(token).catch(() => {});
    await db.from("app_settings").upsert({ key: "site_url", value: appOrigin(req), updated_at: new Date().toISOString() });
    const info = await tgWebhookInfo(token);
    return NextResponse.json({
      ok: true,
      bot: me.username,
      webhook_url: info.url,
      pending: info.pending_update_count ?? 0,
      last_error: info.last_error_message || null,
      link: sec.tg_link_code ? `https://t.me/${me.username}?start=${sec.tg_link_code}` : null,
    });
  } catch (e: any) {
    return fail(`Telegram said: ${e.message}`, 502);
  }
}
