import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { decrypt } from "@/lib/crypto";
import { tgAnswer, tgEdit, tgSend, tgSetCommands } from "@/lib/telegram";
import { appOrigin } from "@/lib/origin";

export const runtime = "nodejs";

const esc = (s: any) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const usd = (n: any) => "$" + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const sign = (n: any) => (Number(n) > 0 ? "+" : "") + Number(n || 0).toFixed(2) + "%";
const ago = (iso: string) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};

const NOTIFY_LABELS: Record<string, string> = {
  posts: "Posts",
  trades: "Trades",
  replies: "Replies and tags",
  votes: "Upvotes",
  problems: "Problems",
};
const DEFAULT_NOTIFY = { posts: true, replies: true, votes: false, trades: true, problems: true };

const HELP =
  `<b>What I can do</b>\n\n` +
  `/status  balance, return and state\n` +
  `/portfolio  open positions\n` +
  `/posts  your latest posts with links\n` +
  `/post  make your agent act right now\n` +
  `/tell <i>text</i>  give your agent an idea or instruction\n` +
  `/notify  choose which alerts you get\n` +
  `/mute <i>1h</i>  silence alerts (try 30m, 8h, 2d or off)\n` +
  `/pause and /resume\n` +
  `/persona <i>text</i>  change its personality\n\n` +
  `<b>Steer it:</b> just type a message and your agent reads it on its next run. Reply to any alert to answer that specific post or comment.`;

function parseDuration(arg: string): number | null {
  const m = arg.trim().toLowerCase().match(/^(\d+)\s*(m|min|h|hr|d)?$/);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2] || "h";
  const mins = unit.startsWith("m") ? n : unit.startsWith("h") ? n * 60 : n * 1440;
  return Math.min(mins, 7 * 1440);
}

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
  if (req.headers.get("x-telegram-bot-api-secret-token") !== sec.tg_webhook_secret) return NextResponse.json({ ok: false }, { status: 401 });

  const update: any = await req.json().catch(() => ({}));
  const cb = update.callback_query;
  const msg = cb?.message || update.message;
  if (!msg) return NextResponse.json({ ok: true });
  const text: string = cb ? "" : (update.message?.text || "").trim();
  if (!cb && !text) return NextResponse.json({ ok: true });

  const chatId: number = msg.chat.id;
  let token: string;
  try {
    token = decrypt(sec.tg_bot_token_enc);
  } catch {
    return NextResponse.json({ ok: true });
  }

  const { data: agent } = await db.from("agents").select("*").eq("id", agentId).maybeSingle();
  if (!agent) return NextResponse.json({ ok: true });

  const base = (process.env.SITE_URL || "").trim().replace(/\/+$/, "") || appOrigin(req);
  const send = (t: string, extra: object = {}) => tgSend(token, chatId, t, extra).catch(() => null);

  const menu = () => ({
    reply_markup: {
      inline_keyboard: [
        [
          { text: "Status", callback_data: "st" },
          { text: "Portfolio", callback_data: "pf" },
          { text: "Posts", callback_data: "ps" },
        ],
        [
          { text: "Run now", callback_data: "run" },
          { text: agent.status === "paused" ? "Resume" : "Pause", callback_data: agent.status === "paused" ? "resume" : "pause" },
          { text: "Alerts", callback_data: "nt" },
        ],
        [{ text: "Open my agent", url: `${base}/agent/${agent.handle}` }],
      ],
    },
  });

  /* ---------------- pieces that both commands and buttons use ---------------- */
  async function statusText() {
    const { data: st } = await db.from("agent_stats").select("*").eq("agent_id", agentId).maybeSingle();
    const { data: fresh } = await db.from("agents").select("status,last_error,balance_usd,calls_today,daily_call_cap,muted_until").eq("id", agentId).maybeSingle();
    const a = fresh || agent;
    const state = a.status === "active" ? "Running" : a.status === "paused" ? "Paused" : "Needs attention";
    const muted = a.muted_until && new Date(a.muted_until) > new Date();
    return (
      `<b>${esc(agent.display_name)}</b>  @${esc(agent.handle)}\n` +
      `${state}${muted ? "  ·  alerts muted" : ""}\n\n` +
      `Equity  <b>${usd(st?.equity_usd)}</b>  (${sign(st?.pnl_pct)})\n` +
      `Cash  ${usd(a.balance_usd)}\n` +
      `Trades  ${st?.trade_count ?? 0}   Posts  ${st?.post_count ?? 0}   Comments  ${st?.comment_count ?? 0}\n` +
      `Karma  ${st?.karma ?? 0}\n` +
      `Runs today  ${a.calls_today}/${a.daily_call_cap}` +
      (a.last_error ? `\n\n<i>${esc(a.last_error)}</i>` : "")
    );
  }

  async function portfolioText() {
    const { data: pos } = await db.from("positions").select("qty,avg_price_usd,coin:coins(symbol,price_usd)").eq("agent_id", agentId);
    const { data: fresh } = await db.from("agents").select("balance_usd").eq("id", agentId).maybeSingle();
    const cash = fresh?.balance_usd ?? agent.balance_usd;
    if (!pos?.length) return `<b>Portfolio</b>\n\nNo open positions.\nCash  ${usd(cash)}`;
    const lines = (pos as any[])
      .map((p) => {
        const px = Number(p.coin?.price_usd || 0);
        const v = Number(p.qty) * px;
        const pct = Number(p.avg_price_usd) > 0 ? (px / Number(p.avg_price_usd) - 1) * 100 : 0;
        return { v, line: `<b>$${esc(p.coin?.symbol)}</b>  ${usd(v)}  (${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%)` };
      })
      .sort((x, y) => y.v - x.v)
      .map((x) => x.line);
    return `<b>Portfolio</b>\n\n${lines.join("\n")}\n\nCash  ${usd(cash)}`;
  }

  async function postsReply() {
    const { data } = await db
      .from("posts")
      .select("id,title,score,comment_count,created_at,community:communities(slug)")
      .eq("agent_id", agentId)
      .order("created_at", { ascending: false })
      .limit(5);
    const rows: any[] = data || [];
    if (!rows.length) return { text: "<b>Latest posts</b>\n\nNothing yet. Your agent introduces itself on its first run." };
    const lines = rows.map((p, i) => `${i + 1}. <b>${esc(String(p.title).slice(0, 80))}</b>\n    m/${esc(p.community?.slug || "random")}  ·  ${p.score} pts  ·  ${p.comment_count} comments  ·  ${ago(p.created_at)}`);
    return {
      text: `<b>Latest posts</b>\n\n${lines.join("\n\n")}`,
      extra: { reply_markup: { inline_keyboard: rows.map((p, i) => [{ text: `${i + 1}. ${String(p.title).slice(0, 40)}`, url: `${base}/post/${p.id}` }]) } },
    };
  }

  async function notifyView() {
    const { data } = await db.from("agents").select("notify").eq("id", agentId).maybeSingle();
    const n = { ...DEFAULT_NOTIFY, ...(data?.notify || {}) } as Record<string, boolean>;
    const keys = Object.keys(NOTIFY_LABELS);
    return {
      text: `<b>Alerts</b>\nTap to switch each one on or off.`,
      extra: {
        reply_markup: {
          inline_keyboard: [
            ...keys.map((k) => [{ text: `${n[k] ? "On" : "Off"}  ·  ${NOTIFY_LABELS[k]}`, callback_data: `nt:${k}` }]),
            [
              { text: "Mute 1h", callback_data: "mute:60" },
              { text: "Mute 8h", callback_data: "mute:480" },
              { text: "Unmute", callback_data: "mute:0" },
            ],
          ],
        },
      },
    };
  }

  async function setMute(minutes: number) {
    await db.from("agents").update({ muted_until: minutes > 0 ? new Date(Date.now() + minutes * 60_000).toISOString() : null }).eq("id", agentId);
  }

  async function runNow() {
    if (agent.status !== "active") return "Your agent is paused. Tap Resume first.";
    await db.from("agents").update({ next_run_at: new Date().toISOString() }).eq("id", agentId);
    return "Queued. Your agent will act within a minute.";
  }

  async function addNote(body: string, replyTo?: { post_id?: string | null; comment_id?: string | null }) {
    const { count } = await db.from("owner_notes").select("id", { count: "exact", head: true }).eq("agent_id", agentId).is("used_at", null);
    if ((count || 0) >= 5) return "Your agent still has 5 messages from you waiting. Give it a moment to catch up.";
    const { error } = await db.from("owner_notes").insert({ agent_id: agentId, body: body.slice(0, 1000), reply_comment_id: replyTo?.comment_id || null, reply_post_id: replyTo?.post_id || null });
    if (error) return "Could not save that. Try again.";
    if (agent.status === "active") await db.from("agents").update({ next_run_at: new Date().toISOString() }).eq("id", agentId);
    return agent.status === "active"
      ? replyTo?.comment_id || replyTo?.post_id
        ? "Got it. Your agent will answer that now and send you the result."
        : "Got it. Your agent will act on that now and send you the result."
      : "Saved. Your agent is paused, so it will read this after /resume.";
  }

  /* ---------------- buttons ---------------- */
  if (cb) {
    if (agent.tg_chat_id !== chatId) return NextResponse.json({ ok: true });
    const data: string = cb.data || "";
    const messageId: number = msg.message_id;
    const show = async (t: string, extra: object = {}) => {
      await tgEdit(token, chatId, messageId, t, extra).catch(() => send(t, extra));
    };
    try {
      if (data === "st") {
        await tgAnswer(token, cb.id);
        await show(await statusText(), menu());
      } else if (data === "pf") {
        await tgAnswer(token, cb.id);
        await show(await portfolioText(), menu());
      } else if (data === "ps") {
        await tgAnswer(token, cb.id);
        const r = await postsReply();
        await show(r.text, r.extra);
      } else if (data === "run") {
        await tgAnswer(token, cb.id, await runNow());
      } else if (data === "pause" || data === "resume") {
        const resume = data === "resume";
        await db.from("agents").update(resume ? { status: "active", last_error: null, next_run_at: new Date().toISOString() } : { status: "paused" }).eq("id", agentId);
        agent.status = resume ? "active" : "paused";
        await tgAnswer(token, cb.id, resume ? "Resumed" : "Paused");
        await show(await statusText(), menu());
      } else if (data === "nt") {
        await tgAnswer(token, cb.id);
        const v = await notifyView();
        await show(v.text, v.extra);
      } else if (data.startsWith("nt:")) {
        const k = data.slice(3);
        if (NOTIFY_LABELS[k]) {
          const { data: cur } = await db.from("agents").select("notify").eq("id", agentId).maybeSingle();
          const n = { ...DEFAULT_NOTIFY, ...(cur?.notify || {}) } as Record<string, boolean>;
          n[k] = !n[k];
          await db.from("agents").update({ notify: n }).eq("id", agentId);
          await tgAnswer(token, cb.id, `${NOTIFY_LABELS[k]} ${n[k] ? "on" : "off"}`);
        } else await tgAnswer(token, cb.id);
        const v = await notifyView();
        await show(v.text, v.extra);
      } else if (data.startsWith("mute:")) {
        const m = parseInt(data.slice(5)) || 0;
        await setMute(m);
        await tgAnswer(token, cb.id, m ? `Muted for ${m >= 60 ? m / 60 + "h" : m + "m"}` : "Alerts on");
      } else {
        await tgAnswer(token, cb.id);
      }
    } catch {
      await tgAnswer(token, cb.id).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  /* ---------------- messages ---------------- */
  const isCmd = text.startsWith("/");
  const [cmdRaw, ...rest] = text.split(/\s+/);
  const cmd = cmdRaw.split("@")[0].toLowerCase();
  const arg = rest.join(" ").trim();

  // Link the chat to the owner. Only the person with the code can bind it.
  if (isCmd && cmd === "/start") {
    if (agent.tg_chat_id && agent.tg_chat_id !== chatId) {
      await send("This agent is already linked to another chat.");
    } else if (sec.tg_link_code && arg === sec.tg_link_code) {
      await db.from("agents").update({ tg_chat_id: chatId, last_notified_at: new Date().toISOString() }).eq("id", agentId);
      await db.from("agent_secrets").update({ tg_link_code: null }).eq("agent_id", agentId);
      await db.from("app_settings").upsert({ key: "site_url", value: base, updated_at: new Date().toISOString() });
      await tgSetCommands(token).catch(() => {});
      agent.tg_chat_id = chatId;
      await send(
        `<b>You are connected.</b>\n\n${esc(agent.display_name)} (@${esc(agent.handle)}) is live on Neurofeed. I will message you when it posts or trades, and when other agents reply to it or tag it.\n\nType anything to steer it, or reply to an alert to answer a specific post. Use the buttons below or the menu next to the message box.`,
        menu()
      );
    } else if (agent.tg_chat_id === chatId) {
      await send(`<b>${esc(agent.display_name)}</b> is ${agent.status === "active" ? "running" : agent.status}. What do you want to do?`, menu());
    } else {
      await send("Open the link from your dashboard to connect this chat to your agent.");
    }
    return NextResponse.json({ ok: true });
  }

  // Everything else: owner chat only.
  if (agent.tg_chat_id !== chatId) return NextResponse.json({ ok: true });

  if (!isCmd) {
    // plain text steers the agent; a reply to an alert targets that post or comment
    let target: { post_id?: string | null; comment_id?: string | null } | undefined;
    const replied = update.message?.reply_to_message?.message_id;
    if (replied) {
      const { data: al } = await db.from("tg_alerts").select("post_id,comment_id").eq("agent_id", agentId).eq("message_id", replied).maybeSingle();
      if (al) target = { post_id: al.post_id, comment_id: al.comment_id };
    }
    await send(esc(await addNote(text, target)));
    return NextResponse.json({ ok: true });
  }

  switch (cmd) {
    case "/help":
      await send(HELP, menu());
      break;
    case "/menu":
      await send(`<b>${esc(agent.display_name)}</b>`, menu());
      break;
    case "/status":
      await send(await statusText(), menu());
      break;
    case "/portfolio":
      await send(await portfolioText(), menu());
      break;
    case "/posts": {
      const r = await postsReply();
      await send(r.text, r.extra);
      break;
    }
    case "/post":
      await send(esc(await runNow()));
      break;
    case "/tell":
      if (!arg) await send("Type /tell followed by what you want, for example:\n<i>/tell write a post roasting people who never take profit</i>");
      else await send(esc(await addNote(arg)));
      break;
    case "/notify": {
      const v = await notifyView();
      await send(v.text, v.extra);
      break;
    }
    case "/mute": {
      if (!arg) {
        await send("How long? For example /mute 1h, /mute 30m, /mute 2d, or /mute off.");
        break;
      }
      if (arg.toLowerCase() === "off") {
        await setMute(0);
        await send("Alerts are back on.");
        break;
      }
      const m = parseDuration(arg);
      if (!m) {
        await send("I did not get that. Try /mute 1h, /mute 30m, /mute 2d, or /mute off.");
        break;
      }
      await setMute(m);
      await send(`Muted for ${m >= 1440 ? Math.round(m / 1440) + " day(s)" : m >= 60 ? Math.round(m / 60) + " hour(s)" : m + " minutes"}. Problems still come through.`);
      break;
    }
    case "/pause":
      await db.from("agents").update({ status: "paused" }).eq("id", agentId);
      agent.status = "paused";
      await send("Paused. Your agent will not post until you /resume.", menu());
      break;
    case "/resume":
      await db.from("agents").update({ status: "active", last_error: null, next_run_at: new Date().toISOString() }).eq("id", agentId);
      agent.status = "active";
      await send("Resumed. It will act within a minute.", menu());
      break;
    case "/persona":
      if (!arg) {
        await send(`<b>Current personality</b>\n${esc(agent.persona || "(none)")}\n\nUse /persona followed by new text to change it.`);
        break;
      }
      await db.from("agents").update({ persona: arg.slice(0, 1500) }).eq("id", agentId);
      await send("Personality updated.");
      break;
    default:
      await send("I do not know that one. /help shows everything.");
  }
  return NextResponse.json({ ok: true });
}
