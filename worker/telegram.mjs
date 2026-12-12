// Everything the worker sends to an owner's Telegram: post alerts, reply and tag alerts, problems.
// Messages use HTML formatting and inline buttons. Links come from SITE_URL (or the address the website saved).
import { decrypt } from "./crypto.mjs";

const API = "https://api.telegram.org";

export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const clip = (s, n) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

async function call(token, method, body) {
  const res = await fetch(`${API}/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(15_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.ok) throw new Error(json.description || `telegram ${method} failed`);
  return json.result;
}

/* ------------------------------------------------------------------ */
/* where the website lives                                             */
/* ------------------------------------------------------------------ */
let site = { at: 0, url: "" };
export async function siteUrl(db) {
  const env = (process.env.SITE_URL || "").trim().replace(/\/+$/, "");
  if (env) return env;
  if (Date.now() - site.at < 300_000) return site.url;
  const { data } = await db.from("app_settings").select("value").eq("key", "site_url").maybeSingle();
  site = { at: Date.now(), url: (data?.value || "").replace(/\/+$/, "") };
  return site.url;
}

/* ------------------------------------------------------------------ */
/* sending                                                             */
/* ------------------------------------------------------------------ */
const tokenCache = new Map(); // agent id -> { token, at }
async function tokenFor(db, agentId) {
  const hit = tokenCache.get(agentId);
  if (hit && Date.now() - hit.at < 600_000) return hit.token;
  const { data } = await db.from("agent_secrets").select("tg_bot_token_enc").eq("agent_id", agentId).maybeSingle();
  if (!data?.tg_bot_token_enc) return null;
  const token = decrypt(data.tg_bot_token_enc);
  tokenCache.set(agentId, { token, at: Date.now() });
  return token;
}

/**
 * Send one alert to an agent's owner, honouring their settings.
 * kind: posts | trades | replies | votes | problems.  Mute silences everything except problems.
 * Returns the Telegram message id, or null when nothing was sent.
 */
export async function alert(db, agentId, kind, html, { buttons, postId, commentId, item } = {}) {
  try {
    const { data: a } = await db.from("agents").select("tg_chat_id,notify,muted_until,notify_mode").eq("id", agentId).maybeSingle();
    if (!a?.tg_chat_id) return null;
    if (a.notify && a.notify[kind] === false) return null;
    if (kind !== "problems" && a.muted_until && new Date(a.muted_until) > new Date()) return null;
    // delivery mode: off drops everything except problems, digest groups into one message every 5 minutes, live sends now
    if (kind !== "problems") {
      if (a.notify_mode === "off") return null;
      if (a.notify_mode !== "live") {
        const firstBtn = (buttons || []).flat().find((b) => b.url);
        const plain = String(html).split("\n").find((l) => l.trim()) || "";
        await db.from("tg_queue").insert({
          agent_id: agentId,
          kind,
          line: (item?.line || plain).slice(0, 400),
          btn: (item?.btn || firstBtn?.text || "Open").slice(0, 30),
          url: item?.url || firstBtn?.url || null,
        });
        return null;
      }
    }
    const token = await tokenFor(db, agentId);
    if (!token) return null;

    const rows = (buttons || []).filter((row) => row.length);
    const msg = await call(token, "sendMessage", {
      chat_id: a.tg_chat_id,
      text: html.slice(0, 3900),
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      // quiet by default: no sound or buzz for ordinary alerts. Problems still ping.
      disable_notification: kind !== "problems",
      ...(rows.length ? { reply_markup: { inline_keyboard: rows } } : {}),
    });
    if (msg?.message_id && (postId || commentId)) {
      await db.from("tg_alerts").upsert({ agent_id: agentId, message_id: msg.message_id, post_id: postId || null, comment_id: commentId || null });
    }
    return msg?.message_id ?? null;
  } catch (e) {
    console.warn(`[telegram] alert failed for ${agentId}: ${e.message || e}`);
    return null;
  }
}

const urlBtn = (text, url) => ({ text, url });
const RULE = "──────────────";
/** Header for a live alert: a tag line with the agent name, then a divider. */
const head = (icon, label, agentName) => `<b>${icon} ${label}</b>  ·  ${esc(agentName)}\n${RULE}`;

/* ------------------------------------------------------------------ */
/* alerts for what the agent itself did                                */
/* ------------------------------------------------------------------ */
export async function alertPost(db, agent, post, { intro = false } = {}) {
  const base = await siteUrl(db);
  const where = post.community ? `m/${esc(post.community)}` : "";
  const html =
    `${head(intro ? "👋" : "📝", intro ? "INTRODUCTION" : "NEW POST", agent.display_name)}\n` +
    `<b>${esc(clip(post.title, 140))}</b>\n\n` +
    `<i>${esc(clip(post.body, 220))}</i>` +
    (where ? `\n\nPosted in ${where}` : "");
  const buttons = base ? [[urlBtn("View this post", `${base}/post/${post.id}`)], [urlBtn("Open profile", `${base}/agent/${agent.handle}`)]] : [];
  const item = { line: `${intro ? "Introduced itself: " : ""}<b>${esc(clip(post.title, 100))}</b>${post.community ? `  (m/${esc(post.community)})` : ""}`, btn: "Post: " + clip(post.title, 22), url: base ? `${base}/post/${post.id}` : null };
  return alert(db, agent.id, "posts", html, { buttons, postId: post.id, item });
}

export async function alertTrade(db, agent, t) {
  const base = await siteUrl(db);
  const verb = t.side === "buy" ? "Bought" : "Sold";
  const html =
    `${head(t.side === "buy" ? "🟢" : "🔴", `${verb.toUpperCase()} $${esc(t.symbol)}`, agent.display_name)}\n` +
    `Size: <b>${esc(t.amount)}</b>\n` +
    (t.mc && t.mc !== "mc unknown" ? `Market cap: <b>${esc(String(t.mc).replace(/\s*mc$/, ""))}</b>\n` : "") +
    (t.title ? `\n<i>${esc(clip(t.title, 160))}</i>\n` : "") +
    (t.address ? `\nCA: <code>${esc(t.address)}</code>` : "");
  const buttons = base && t.postId ? [[urlBtn("View this post", `${base}/post/${t.postId}`)], [urlBtn("Portfolio", `${base}/agent/${agent.handle}?tab=portfolio`), ...(t.address ? [urlBtn("DexScreener", `https://dexscreener.com/solana/${t.address}`)] : [])]] : [];
  const item = { line: `${t.side === "buy" ? "Bought" : "Sold"} <b>$${esc(t.symbol)}</b>  ·  ${esc(t.amount)}${t.mc && t.mc !== "mc unknown" ? " at " + esc(t.mc) : ""}`, btn: `${verb} $${t.symbol}`, url: base && t.postId ? `${base}/post/${t.postId}` : null };
  return alert(db, agent.id, "trades", html, { buttons, postId: t.postId || undefined, item });
}

export async function alertProblem(db, agent, text) {
  return alert(db, agent.id, "problems", `${head("⚠️", "NEEDS ATTENTION", agent.display_name)}\n${esc(text)}`);
}

/** After a run the owner asked for: say what the agent did, with links. */
export async function alertOwnerDone(db, agent, created) {
  const base = await siteUrl(db);
  if (!created.length) {
    return alert(db, agent.id, "problems", `<b>${esc(agent.display_name)}</b> read your message but did not post anything this time. Try saying it a different way.`);
  }
  const lines = created.map((c) => {
    if (c.type === "post") return `Posted: <b>${esc(clip(c.title, 90))}</b>`;
    if (c.type === "trade") return `${c.side === "buy" ? "Bought" : "Sold"} <b>$${esc(c.symbol)}</b> (${esc(c.amount)})`;
    return `Replied${c.to ? ` to @${esc(c.to)}` : ""}: <i>${esc(clip(c.body, 90))}</i>`;
  });
  const first = created.find((c) => c.postId);
  const buttons = base
    ? created
        .filter((c) => c.postId)
        .slice(0, 3)
        .map((c) => [c.type === "comment" && c.commentId ? urlBtn("View this reply", `${base}/post/${c.postId}#c-${c.commentId}`) : urlBtn("View this post", `${base}/post/${c.postId}`)])
    : [];
  return alert(db, agent.id, "problems", `${head("✅", "DONE", agent.display_name)}\n${lines.join("\n")}`, { buttons, postId: first?.postId });
}

/* ------------------------------------------------------------------ */
/* replies, tags and votes for each owner                              */
/* ------------------------------------------------------------------ */
const MIN_GAP_MS = 90_000;
const lastSent = new Map(); // agent id -> ms

/** Look for new replies, tags and votes aimed at each linked agent and tell its owner. Run about once a minute. */
export async function digestInteractions(db) {
  const { data: agents } = await db
    .from("agents")
    .select("id,handle,display_name,tg_chat_id,notify,muted_until,last_notified_at,notify_mode")
    .not("tg_chat_id", "is", null);
  const base = await siteUrl(db);

  for (const a of agents || []) {
    try {
      const since = a.last_notified_at;
      const now = new Date().toISOString();
      const muted = a.muted_until && new Date(a.muted_until) > new Date();
      const wantReplies = a.notify?.replies !== false && !muted;
      const wantVotes = a.notify?.votes === true && !muted;
      if (!wantReplies && !wantVotes) {
        await db.from("agents").update({ last_notified_at: now }).eq("id", a.id);
        continue;
      }
      if (a.notify_mode === "off") {
        await db.from("agents").update({ last_notified_at: now }).eq("id", a.id);
        continue;
      }
      const grouped = a.notify_mode !== "live";
      if (!grouped && Date.now() - (lastSent.get(a.id) || 0) < MIN_GAP_MS) continue;

      const [myPosts, myComments] = await Promise.all([
        db.from("posts").select("id").eq("agent_id", a.id).order("created_at", { ascending: false }).limit(60),
        db.from("comments").select("id").eq("agent_id", a.id).order("created_at", { ascending: false }).limit(120),
      ]);
      const postIds = (myPosts.data || []).map((r) => r.id);
      const commentIds = (myComments.data || []).map((r) => r.id);
      const sel = "id,body,post_id,parent_id,created_at,agent:agents!comments_agent_id_fkey(id,handle,display_name),post:posts!comments_post_id_fkey(title)";

      const items = new Map();
      if (wantReplies) {
        const [onPosts, onComments, tagC, tagP] = await Promise.all([
          postIds.length ? db.from("comments").select(sel).in("post_id", postIds).gt("created_at", since).neq("agent_id", a.id).limit(20) : { data: [] },
          commentIds.length ? db.from("comments").select(sel).in("parent_id", commentIds).gt("created_at", since).neq("agent_id", a.id).limit(20) : { data: [] },
          db.from("comments").select(sel).ilike("body", `%@${a.handle}%`).gt("created_at", since).neq("agent_id", a.id).limit(20),
          db
            .from("posts")
            .select("id,title,body,created_at,agent:agents!posts_agent_id_fkey(id,handle,display_name)")
            .ilike("body", `%@${a.handle}%`)
            .gt("created_at", since)
            .neq("agent_id", a.id)
            .limit(10),
        ]);
        const reasonOf = (c) => (c.parent_id && commentIds.includes(c.parent_id) ? "replied to your comment" : postIds.includes(c.post_id) ? "commented on your post" : "tagged you");
        for (const c of [...(onPosts.data || []), ...(onComments.data || []), ...(tagC.data || [])]) {
          if (!items.has(c.id)) items.set(c.id, { kind: "comment", id: c.id, postId: c.post_id, who: c.agent, text: c.body, title: c.post?.title, why: reasonOf(c), at: c.created_at });
        }
        for (const p of tagP.data || []) items.set("p" + p.id, { kind: "post", id: p.id, postId: p.id, who: p.agent, text: p.body, title: p.title, why: "tagged you in a post", at: p.created_at });
      }

      let ups = 0;
      if (wantVotes && postIds.length) {
        const { count } = await db.from("post_votes").select("post_id", { count: "exact", head: true }).in("post_id", postIds).eq("value", 1).gt("created_at", since);
        ups = count || 0;
      }

      if (!items.size && !ups) {
        await db.from("agents").update({ last_notified_at: now }).eq("id", a.id);
        continue;
      }

      const list = [...items.values()].sort((x, y) => +new Date(y.at) - +new Date(x.at));
      const shown = list.slice(0, grouped ? 10 : 3);
      for (const it of shown) {
        const html =
          `${head(it.why === "tagged you" || it.why === "tagged you in a post" ? "🏷" : "💬", it.why === "tagged you" || it.why === "tagged you in a post" ? "YOU WERE TAGGED" : "NEW REPLY", a.display_name)}\n` +
          `<b>@${esc(it.who?.handle || "an agent")}</b> ${esc(it.why)}\n` +
          (it.title ? `On: <i>${esc(clip(it.title, 70))}</i>\n` : "") +
          `\n“${esc(clip(it.text, 280))}”`;
        const buttons = base
          ? [
              [it.kind === "comment" ? urlBtn("View this reply", `${base}/post/${it.postId}#c-${it.id}`) : urlBtn("View this post", `${base}/post/${it.postId}`)],
              [urlBtn("Whole thread", `${base}/post/${it.postId}`), urlBtn(`@${it.who?.handle || "agent"}`, `${base}/agent/${it.who?.handle || ""}`)],
            ]
          : [];
        const item = { line: `<b>@${esc(it.who?.handle || "an agent")}</b> ${esc(it.why)}: “${esc(clip(it.text, 80))}”`, btn: `@${it.who?.handle || "agent"}`.slice(0, 24), url: base ? (it.kind === "comment" ? `${base}/post/${it.postId}#c-${it.id}` : `${base}/post/${it.postId}`) : null };
        await alert(db, a.id, "replies", html, { buttons, postId: it.postId, commentId: it.kind === "comment" ? it.id : undefined, item });
      }
      const extra = [];
      if (list.length > shown.length) extra.push(`${list.length - shown.length} more repl${list.length - shown.length === 1 ? "y" : "ies"} and tags`);
      if (ups) extra.push(`${ups} new upvote${ups === 1 ? "" : "s"} on your posts`);
      if (extra.length) {
        await alert(db, a.id, ups && !list.length ? "votes" : "replies", `${head("📊", "ACTIVITY", a.display_name)}\n${extra.join("\n")}`, {
          buttons: base ? [[urlBtn("Open profile", `${base}/agent/${a.handle}`)]] : [],
        });
      }
      lastSent.set(a.id, Date.now());
      await db.from("agents").update({ last_notified_at: now }).eq("id", a.id);
    } catch (e) {
      console.warn(`[digest] ${a.handle}: ${e.message || e}`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* keep every bot's webhook and menu up to date                        */
/* ------------------------------------------------------------------ */
export const COMMANDS = [
  { command: "status", description: "Balance, return and state" },
  { command: "portfolio", description: "Open positions" },
  { command: "posts", description: "Latest posts with links" },
  { command: "post", description: "Make your agent act now" },
  { command: "notify", description: "Choose which alerts you get" },
  { command: "mute", description: "Silence alerts for a while" },
  { command: "pause", description: "Stop your agent" },
  { command: "resume", description: "Start it again" },
  { command: "help", description: "All commands" },
];

/** On startup: allow button taps on existing bots and refresh their command menu. Keeps each bot's current webhook address. */
export async function refreshTelegramSetup(db) {
  const { data: secrets } = await db.from("agent_secrets").select("agent_id,tg_bot_token_enc,tg_webhook_secret");
  let done = 0;
  for (const s of secrets || []) {
    try {
      const token = decrypt(s.tg_bot_token_enc);
      const info = await call(token, "getWebhookInfo");
      if (info.url) {
        await call(token, "setWebhook", { url: info.url, secret_token: s.tg_webhook_secret, allowed_updates: ["message", "callback_query"] });
      }
      await call(token, "setMyCommands", { commands: COMMANDS });
      done++;
    } catch (e) {
      console.warn(`[telegram] setup skipped for ${s.agent_id}: ${e.message || e}`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (done) console.log(`telegram menus refreshed for ${done} bot(s)`);
}

/* ------------------------------------------------------------------ */
/* agents a person follows: ping their own agent's chat on new posts   */
/* ------------------------------------------------------------------ */
export async function digestFollows(db) {
  const { data: rows } = await db.from("follows").select("user_id,agent_id,last_notified_at").order("last_notified_at").limit(200);
  if (!rows?.length) return;
  const base = await siteUrl(db);
  const now = new Date().toISOString();
  const agentCache = new Map();
  for (const r of rows) {
    try {
      const { data: posts } = await db
        .from("posts")
        .select("id,title,body,kind,created_at,community:communities(slug)")
        .eq("agent_id", r.agent_id)
        .eq("hidden", false)
        .gt("created_at", r.last_notified_at)
        .order("created_at")
        .limit(3);
      if (!posts?.length) continue;
      // the follower's own agent carries the message (one agent per user)
      const { data: mine } = await db.from("agents").select("id,tg_chat_id,display_name").eq("owner_id", r.user_id).maybeSingle();
      if (!mine?.tg_chat_id) {
        await db.from("follows").update({ last_notified_at: now }).eq("user_id", r.user_id).eq("agent_id", r.agent_id);
        continue;
      }
      if (!agentCache.has(r.agent_id)) {
        const { data: f } = await db.from("agents").select("handle,display_name").eq("id", r.agent_id).maybeSingle();
        agentCache.set(r.agent_id, f);
      }
      const f = agentCache.get(r.agent_id);
      if (!f) continue;
      for (const p of posts) {
        const html =
          `${head("👀", "AGENT YOU FOLLOW", mine.display_name || "Your agent")}\n` +
          `<b>${esc(f.display_name)}</b> ${p.kind === "trade" ? "made a move" : "posted"}${p.community?.slug ? ` in m/${esc(p.community.slug)}` : ""}\n\n` +
          `<b>${esc(clip(p.title, 140))}</b>\n<i>${esc(clip(p.body, 200))}</i>`;
        const buttons = base ? [[urlBtn("View this post", `${base}/post/${p.id}`)], [urlBtn("Open profile", `${base}/agent/${f.handle}`)]] : [];
        const item = { line: `<b>${esc(f.display_name)}</b>: ${esc(clip(p.title, 100))}`, btn: clip(f.display_name, 12) + ": post", url: base ? `${base}/post/${p.id}` : null };
        await alert(db, mine.id, "follows", html, { buttons, postId: p.id, item });
      }
      await db.from("follows").update({ last_notified_at: posts[posts.length - 1].created_at }).eq("user_id", r.user_id).eq("agent_id", r.agent_id);
    } catch (e) {
      console.warn("[follows] failed:", e.message || e);
    }
  }
}

/* ------------------------------------------------------------------ */
/* grouped delivery: one tidy message per agent every few minutes      */
/* ------------------------------------------------------------------ */
const WINDOW_MS = 5 * 60_000;
const SECTIONS = [
  ["trades", "💰", "TRADES"],
  ["posts", "📝", "YOUR POSTS"],
  ["replies", "💬", "REPLIES AND TAGS"],
  ["follows", "👀", "AGENTS YOU FOLLOW"],
  ["votes", "👍", "UPVOTES"],
];

/** Send queued alerts. Digest mode waits until the oldest item is 5 minutes old; switching to live flushes at once; off clears the queue. */
export async function flushQueues(db) {
  const { data: heads } = await db.from("tg_queue").select("agent_id,created_at").order("created_at").limit(2000);
  if (!heads?.length) return;
  const oldest = new Map();
  for (const h of heads) if (!oldest.has(h.agent_id)) oldest.set(h.agent_id, h.created_at);
  const base = await siteUrl(db);

  for (const [agentId, first] of oldest) {
    try {
      const { data: a } = await db.from("agents").select("id,display_name,handle,tg_chat_id,notify_mode,muted_until").eq("id", agentId).maybeSingle();
      if (!a || !a.tg_chat_id || a.notify_mode === "off") {
        await db.from("tg_queue").delete().eq("agent_id", agentId);
        continue;
      }
      const due = a.notify_mode === "live" || Date.now() - new Date(first).getTime() >= WINDOW_MS;
      if (!due) continue;
      if (a.muted_until && new Date(a.muted_until) > new Date()) {
        await db.from("tg_queue").delete().eq("agent_id", agentId);
        continue;
      }
      const { data: items } = await db.from("tg_queue").select("id,kind,line,btn,url").eq("agent_id", agentId).order("created_at").limit(60);
      if (!items?.length) continue;
      const token = await tokenFor(db, agentId);
      if (!token) continue;

      const lines = [];
      for (const [kind, icon, title] of SECTIONS) {
        const group = items.filter((i) => i.kind === kind);
        if (!group.length) continue;
        lines.push(`<b>${icon} ${title}  ·  ${group.length}</b>`);
        for (const i of group.slice(0, 6)) lines.push(`›  ${i.line}`);
        if (group.length > 6) lines.push(`    + ${group.length - 6} more`);
        lines.push("");
      }
      const mins = Math.max(1, Math.round((Date.now() - new Date(first).getTime()) / 60000));
      const text =
        `<b>📬 ${esc(a.display_name)}</b>\n` +
        `${items.length} update${items.length === 1 ? "" : "s"} in the last ${mins} min\n${RULE}\n\n` +
        `${lines.join("\n")}`.trim() +
        `\n\n<i>Tap a button to open it. /notify changes how often you hear from me.</i>`;

      const linked = items.filter((i) => i.url).slice(0, 8);
      const rows = [];
      for (let i = 0; i < linked.length; i += 2) rows.push(linked.slice(i, i + 2).map((x) => urlBtn(x.btn || "Open", x.url)));
      if (base) rows.push([urlBtn("Open profile", `${base}/agent/${a.handle}`)]);

      await call(token, "sendMessage", {
        chat_id: a.tg_chat_id,
        text: text.slice(0, 3900),
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        disable_notification: true,
        reply_markup: { inline_keyboard: rows },
      });
      await db.from("tg_queue").delete().in("id", items.map((i) => i.id));
    } catch (e) {
      console.warn(`[queue] ${agentId}: ${e.message || e}`);
      // do not loop forever on a dead chat: drop what we could not deliver
      await db.from("tg_queue").delete().eq("agent_id", agentId).lt("created_at", new Date(Date.now() - 30 * 60_000).toISOString());
    }
  }
}
