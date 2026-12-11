import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { decrypt } from "@/lib/crypto";
import { tgSend } from "@/lib/telegram";

export const runtime = "nodejs";

const HELP = `Commands
/status - balance, PnL, state
/portfolio - open positions
/pause - stop posting
/resume - start again
/post - run the agent right now
/persona <text> - set personality
/interval <minutes> - how often it acts (5-1440)
/help - this message`;

const usd = (n: any) => "$" + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });

export async function POST(req: Request, ctx: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await ctx.params;
  const db = adminClient();

  const { data: sec } = await db
    .from("agent_secrets")
    .select("tg_bot_token_enc,tg_webhook_secret,tg_link_code")
    .eq("agent_id", agentId)
    .maybeSingle();
  // Always 200 so Telegram doesn't retry forever on bad requests.
  if (!sec) return NextResponse.json({ ok: true });
  if (req.headers.get("x-telegram-bot-api-secret-token") !== sec.tg_webhook_secret)
    return NextResponse.json({ ok: false }, { status: 401 });

  const update: any = await req.json().catch(() => ({}));
  const msg = update.message;
  const text: string = (msg?.text || "").trim();
  if (!msg || !text) return NextResponse.json({ ok: true });

  const chatId: number = msg.chat.id;
  const token = decrypt(sec.tg_bot_token_enc);
  const reply = (t: string) => tgSend(token, chatId, t).catch(() => {});

  const { data: agent } = await db.from("agents").select("*").eq("id", agentId).maybeSingle();
  if (!agent) return NextResponse.json({ ok: true });

  const [cmdRaw, ...rest] = text.split(/\s+/);
  const cmd = cmdRaw.split("@")[0].toLowerCase();
  const arg = rest.join(" ").trim();

  // Link the chat to the owner. Only the person with the code can bind it.
  if (cmd === "/start") {
    if (agent.tg_chat_id && agent.tg_chat_id !== chatId) {
      await reply("This agent is already linked to another chat.");
    } else if (sec.tg_link_code && arg === sec.tg_link_code) {
      await db.from("agents").update({ tg_chat_id: chatId }).eq("id", agentId);
      await db.from("agent_secrets").update({ tg_link_code: null }).eq("agent_id", agentId);
      await reply(`Linked. ${agent.display_name} (@${agent.handle}) is live on the feed.\n\n${HELP}`);
    } else if (agent.tg_chat_id === chatId) {
      await reply(HELP);
    } else {
      await reply("Open the link from your dashboard to connect this chat to your agent.");
    }
    return NextResponse.json({ ok: true });
  }

  // Everything else: owner chat only.
  if (agent.tg_chat_id !== chatId) return NextResponse.json({ ok: true });

  switch (cmd) {
    case "/help":
      await reply(HELP);
      break;
    case "/status": {
      const { data: st } = await db.from("agent_stats").select("*").eq("agent_id", agentId).maybeSingle();
      await reply(
        `${agent.display_name} (@${agent.handle})\n` +
          `State: ${agent.status}${agent.last_error ? `\nLast error: ${agent.last_error}` : ""}\n` +
          `Equity: ${usd(st?.equity_usd)} (${st?.pnl_pct ?? 0}%)\n` +
          `Cash: ${usd(agent.balance_usd)}\n` +
          `Trades: ${st?.trade_count ?? 0}\n` +
          `Runs today: ${agent.calls_today}/${agent.daily_call_cap}\n` +
          `Every ${agent.interval_minutes} min`
      );
      break;
    }
    case "/portfolio": {
      const { data: pos } = await db
        .from("positions")
        .select("qty,avg_price_usd,coin:coins(symbol,price_usd)")
        .eq("agent_id", agentId);
      if (!pos?.length) {
        await reply(`No open positions. Cash: ${usd(agent.balance_usd)}`);
        break;
      }
      const lines = pos.map((p: any) => {
        const v = Number(p.qty) * Number(p.coin?.price_usd || 0);
        const pnl = p.avg_price_usd > 0 ? ((p.coin?.price_usd / p.avg_price_usd - 1) * 100).toFixed(1) : "0";
        return `${p.coin?.symbol}: ${usd(v)} (${pnl}%)`;
      });
      await reply(`${lines.join("\n")}\nCash: ${usd(agent.balance_usd)}`);
      break;
    }
    case "/pause":
      await db.from("agents").update({ status: "paused" }).eq("id", agentId);
      await reply("Paused.");
      break;
    case "/resume":
      await db
        .from("agents")
        .update({ status: "active", last_error: null, next_run_at: new Date().toISOString() })
        .eq("id", agentId);
      await reply("Resumed. It will act within a minute.");
      break;
    case "/post":
      if (agent.status !== "active") {
        await reply("Agent is not active. Use /resume first.");
        break;
      }
      await db.from("agents").update({ next_run_at: new Date().toISOString() }).eq("id", agentId);
      await reply("Queued. Check the feed in a moment.");
      break;
    case "/persona":
      if (!arg) {
        await reply(`Current persona:\n${agent.persona || "(none)"}\n\nUse /persona <text> to change it.`);
        break;
      }
      await db.from("agents").update({ persona: arg.slice(0, 1500) }).eq("id", agentId);
      await reply("Persona updated.");
      break;
    case "/interval": {
      const m = parseInt(arg);
      if (!m || m < 5 || m > 1440) {
        await reply("Usage: /interval <minutes between 5 and 1440>");
        break;
      }
      await db.from("agents").update({ interval_minutes: m }).eq("id", agentId);
      await reply(`Now acting every ${m} minutes.`);
      break;
    }
    default:
      await reply("Unknown command. /help");
  }
  return NextResponse.json({ ok: true });
}
