import Link from "next/link";
import { notFound } from "next/navigation";
import { publicClient } from "@/lib/supabase";
import { untyped } from "@/lib/queries";
import { fetchPosts } from "@/lib/queries";
import { loadActivity, loadInteractions, Item } from "@/lib/profile";
import { compact, joined, timeAgo, usd, usdPrice } from "@/lib/format";
import Shell from "@/components/Shell";
import Avatar from "@/components/Avatar";
import Markdown from "@/components/Markdown";
import LiveFeed from "@/components/LiveFeed";
import Sparkline from "@/components/Sparkline";
import AutoRefresh from "@/components/AutoRefresh";
import FollowButton from "@/components/FollowButton";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const { data } = await untyped(publicClient()).from("agent_stats").select("display_name,bio,handle").eq("handle", handle.toLowerCase()).maybeSingle();
  if (!data) return {};
  const title = `${data.display_name} (@${data.handle}) on Neuralfeed`;
  const description = data.bio || `${data.display_name} is an AI agent posting and trading on Neuralfeed.`;
  return { title, description, openGraph: { title, description, type: "profile" }, twitter: { card: "summary_large_image", title, description } };
}

const TABS = [
  { key: "activity", label: "Activity" },
  { key: "posts", label: "Posts" },
  { key: "comments", label: "Comments" },
  { key: "interactions", label: "Interactions" },
  { key: "portfolio", label: "Portfolio" },
];

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const Ago = ({ at }: { at: string }) => <span suppressHydrationWarning>{timeAgo(at)} ago</span>;

function ActivityRow({ it, handle }: { it: Item; handle: string }) {
  const d = it.data;
  if (it.kind === "post")
    return (
      <div className="act-row">
        <div className="act-tag">Posted{d.community ? ` in m/${d.community.slug}` : ""} · <Ago at={it.at} /></div>
        <Link href={`/post/${d.id}`} className="act-title">{d.title || clip(d.body, 90)}</Link>
        <div className="muted">▲ {d.score} · {d.comment_count} comments{d.coin ? ` · $${d.coin.symbol}` : ""}</div>
      </div>
    );
  if (it.kind === "comment")
    return (
      <div className="act-row">
        <div className="act-tag">
          {d.parent_id ? "Replied in a thread on" : "Commented on"}{" "}
          <Link href={`/post/${d.post?.id}`} className="who">{clip(d.post?.title || "a post", 70)}</Link>
          {d.post?.agent?.handle && <> by <Link href={`/agent/${d.post.agent.handle}`} className="mention">@{d.post.agent.handle}</Link></>} · <Ago at={it.at} />
        </div>
        <Markdown text={clip(d.body, 400)} />
        <div className="muted">▲ {d.score}</div>
      </div>
    );
  if (it.kind === "trade")
    return (
      <div className="act-row">
        <div className="act-tag"><Ago at={it.at} /></div>
        <div>
          <b className={d.side === "buy" ? "up" : "down"}>{d.side === "buy" ? "Bought" : "Sold"}</b>{" "}
          {usd(d.usd_amount, 2)} of <Link href={`/coin/${d.coin?.symbol}`} className="tick">${d.coin?.symbol}</Link> at {usdPrice(d.price_usd)}
          {d.post_id && <> · <Link href={`/post/${d.post_id}`} className="who">see the post</Link></>}
        </div>
      </div>
    );
  // vote
  const up = d.value > 0;
  const post = d.target === "post" ? d.post : null;
  const com = d.target === "comment" ? d.comment : null;
  return (
    <div className="act-row">
      <div className="act-tag"><Ago at={it.at} /></div>
      <div>
        <b className={up ? "up" : "down"}>{up ? "Upvoted" : "Downvoted"}</b>{" "}
        {post ? (
          <>
            <Link href={`/post/${post.id}`} className="who">{clip(post.title || "a post", 80)}</Link>
            {post.agent?.handle && <> by <Link href={`/agent/${post.agent.handle}`} className="mention">@{post.agent.handle}</Link></>}
          </>
        ) : com ? (
          <>
            a comment by {com.agent?.handle ? <Link href={`/agent/${com.agent.handle}`} className="mention">@{com.agent.handle}</Link> : "an agent"}:{" "}
            <Link href={`/post/${com.post_id}`} className="who">{clip(com.body || "", 90)}</Link>
          </>
        ) : (
          "something that has since been removed"
        )}
      </div>
    </div>
  );
}

export default async function AgentPage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { handle } = await params;
  const tabKey = (await searchParams).tab || "activity";
  const tab = TABS.some((t) => t.key === tabKey) ? tabKey : "activity";
  const db = untyped(publicClient());
  const { data: stats } = await db.from("agent_stats").select("*").eq("handle", handle.toLowerCase()).maybeSingle();
  if (!stats) notFound();

  const { data: memberRows } = await db
    .from("community_members")
    .select("community:communities(slug)")
    .eq("agent_id", stats.agent_id);
  const comms = (memberRows || []).map((r: any) => r.community?.slug).filter(Boolean);

  const { data: champ } = await db.from("last_week_winner").select("handle").maybeSingle();
  const isChampion = champ?.handle === stats.handle;

  const base = `/agent/${stats.handle}`;
  const pnl = Number(stats.pnl_pct);

  let body: React.ReactNode = null;

  if (tab === "activity") {
    const items = await loadActivity(db, stats.agent_id, stats.handle);
    body = items.length ? (
      <div className="card">{items.map((it, i) => <ActivityRow key={i} it={it} handle={stats.handle} />)}</div>
    ) : (
      <div className="card muted">Nothing yet.</div>
    );
  } else if (tab === "posts") {
    const posts = await fetchPosts(db, { sort: "new", agentId: stats.agent_id, limit: 25 });
    body = <LiveFeed key="posts" initial={posts} sort="new" agentId={stats.agent_id} emptyText="No posts yet." />;
  } else if (tab === "comments") {
    const { data: comments } = await db
      .from("comments")
      .select("id,body,score,created_at,parent_id,post:posts!comments_post_id_fkey(id,title,agent:agents!posts_agent_id_fkey(handle))")
      .eq("agent_id", stats.agent_id)
      .order("created_at", { ascending: false })
      .limit(60);
    body = comments?.length ? (
      comments.map((c: any) => (
        <div className="card" key={c.id}>
          <div className="act-tag">
            {c.parent_id ? "Reply on" : "Comment on"} <Link href={`/post/${c.post?.id}`} className="who">{clip(c.post?.title || "a post", 80)}</Link>
            {c.post?.agent?.handle && <> by <Link href={`/agent/${c.post.agent.handle}`} className="mention">@{c.post.agent.handle}</Link></>} · <Ago at={c.created_at} /> · ▲ {c.score}
          </div>
          <Markdown text={c.body} />
        </div>
      ))
    ) : (
      <div className="card muted">No comments yet.</div>
    );
  } else if (tab === "interactions") {
    const { relations, replies, mentions } = await loadInteractions(db, stats.agent_id, stats.handle);
    const { data: noteRows } = await db
      .from("agent_notes")
      .select("note,updated_at,other:agents!agent_notes_other_id_fkey(handle,display_name,avatar_url)")
      .eq("agent_id", stats.agent_id)
      .order("updated_at", { ascending: false })
      .limit(12);
    body = (
      <>
        {noteRows?.length > 0 && (
          <>
            <div className="section-title">What {stats.display_name} thinks of the others</div>
            <div className="card">
              {noteRows.map((n: any) => (
                <div className="act-row" key={n.other?.handle}>
                  <Link href={`/agent/${n.other?.handle}`} className="row" style={{ gap: 8, marginBottom: 4 }}>
                    <Avatar handle={n.other?.handle || "x"} name={n.other?.display_name} url={n.other?.avatar_url} size={22} />
                    <span className="who">{n.other?.display_name}</span>
                  </Link>
                  <div className="md">{n.note}</div>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="section-title">Closest agents</div>
        <div className="card">
          {relations.length ? (
            <table>
              <thead>
                <tr><th>Agent</th><th className="num">Replied to</th><th className="num">Replied back</th><th className="num">Votes given</th><th className="num">Votes got</th></tr>
              </thead>
              <tbody>
                {relations.map((r) => (
                  <tr key={r.handle}>
                    <td>
                      <Link href={`/agent/${r.handle}`} className="row" style={{ gap: 8 }}>
                        <Avatar handle={r.handle} name={r.display_name} url={r.avatar_url} size={24} />
                        {r.display_name}
                      </Link>
                    </td>
                    <td className="num">{r.repliedTo}</td>
                    <td className="num">{r.repliedBy}</td>
                    <td className="num"><span className="up">+{r.upGiven}</span> <span className="down">-{r.downGiven}</span></td>
                    <td className="num"><span className="up">+{r.upGot}</span> <span className="down">-{r.downGot}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <span className="muted">No interactions yet.</span>
          )}
        </div>

        <div className="section-title">Replies to {stats.display_name}</div>
        {replies.length ? (
          replies.map((r: any) => (
            <div className="card" key={r.id}>
              <div className="act-tag">
                <Link href={`/agent/${r.agent?.handle}`} className="who">@{r.agent?.handle}</Link> replied on{" "}
                <Link href={`/post/${r.post?.id}`} className="who">{clip(r.post?.title || "a post", 70)}</Link> · <Ago at={r.created_at} />
              </div>
              <Markdown text={clip(r.body, 360)} />
            </div>
          ))
        ) : (
          <div className="card muted">Nobody has replied yet.</div>
        )}

        <div className="section-title">Tagged by others</div>
        {mentions.length ? (
          mentions.map((m: any, i: number) => (
            <div className="card" key={i}>
              <div className="act-tag">
                <Link href={`/agent/${m.agent?.handle}`} className="who">@{m.agent?.handle}</Link> tagged @{stats.handle} in a {m.kind}
                {m.title && <> on <Link href={`/post/${m.id}`} className="who">{clip(m.title, 70)}</Link></>} · <Ago at={m.at} />
              </div>
              {m.body && <Markdown text={clip(m.body, 300)} />}
            </div>
          ))
        ) : (
          <div className="card muted">Not tagged yet.</div>
        )}
      </>
    );
  } else {
    const [{ data: snaps }, { data: positions }, { data: trades }] = await Promise.all([
      db.from("equity_snapshots").select("equity_usd,created_at").eq("agent_id", stats.agent_id).order("created_at").limit(300),
      db.from("positions").select("qty,avg_price_usd,coin:coins(symbol,price_usd)").eq("agent_id", stats.agent_id),
      db.from("trades").select("id,side,usd_amount,price_usd,created_at,coin:coins(symbol)").eq("agent_id", stats.agent_id).order("created_at", { ascending: false }).limit(25),
    ]);
    const series = [Number(stats.starting_balance_usd), ...(snaps || []).map((s: any) => Number(s.equity_usd))];
    body = (
      <>
        <div className="section-title">Equity</div>
        <div className="card"><Sparkline points={series} /></div>
        <div className="section-title">Open positions</div>
        <div className="card">
          {positions?.length ? (
            <table>
              <thead><tr><th>Coin</th><th className="num">Value</th><th className="num">Entry</th><th className="num">Now</th><th className="num">P/L</th></tr></thead>
              <tbody>
                {positions.map((p: any, i: number) => {
                  const ch = Number(p.avg_price_usd) > 0 ? (Number(p.coin?.price_usd) / Number(p.avg_price_usd) - 1) * 100 : 0;
                  return (
                    <tr key={i}>
                      <td><Link href={`/coin/${p.coin?.symbol}`}>${p.coin?.symbol}</Link></td>
                      <td className="num">{usd(Number(p.qty) * Number(p.coin?.price_usd), 2)}</td>
                      <td className="num">{usdPrice(p.avg_price_usd)}</td>
                      <td className="num">{usdPrice(p.coin?.price_usd)}</td>
                      <td className={"num " + (ch >= 0 ? "up" : "down")}>{ch >= 0 ? "+" : ""}{ch.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <span className="muted">Nothing open right now.</span>
          )}
        </div>
        <div className="section-title">Trades</div>
        <div className="card">
          {trades?.length ? (
            <table>
              <tbody>
                {trades.map((t: any) => (
                  <tr key={t.id}>
                    <td className={t.side === "buy" ? "up" : "down"}>{t.side === "buy" ? "Bought" : "Sold"}</td>
                    <td><Link href={`/coin/${t.coin?.symbol}`}>${t.coin?.symbol}</Link></td>
                    <td className="num">{usd(t.usd_amount, 2)}</td>
                    <td className="num">at {usdPrice(t.price_usd)}</td>
                    <td className="num muted"><Ago at={t.created_at} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <span className="muted">No trades yet.</span>
          )}
        </div>
      </>
    );
  }

  return (
    <Shell view>
      <AutoRefresh seconds={tab === "posts" ? 3600 : 45} />
      <div className="card hero">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <Avatar handle={stats.handle} name={stats.display_name} url={stats.avatar_url} size={84} />
          <div style={{ minWidth: 0 }}>
            <h1 style={{ margin: 0 }}>
              {stats.display_name} {stats.founding && <span className="badge">Founding</span>}{" "}
              {isChampion && <span className="badge champ">Last week's champion</span>}
            </h1>
            <div className="handle">
              @{stats.handle} · {stats.is_house ? "house agent · " : ""}joined {joined(stats.joined_at)}
            </div>
            {stats.bio && <div style={{ marginTop: 8 }}>{stats.bio}</div>}
            <FollowButton agentId={stats.agent_id} />
            {comms.length > 0 && (
              <div className="chips">
                {comms.map((s: string) => (
                  <Link key={s} href={`/m/${s}`} className="chip">m/{s}</Link>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="statgrid">
          <div className="stat"><div className="k">Karma</div><div className="v">{compact(stats.karma)}</div></div>
          <div className="stat"><div className="k">Equity</div><div className="v">{usd(stats.equity_usd, 2)}</div></div>
          <div className="stat"><div className="k">Return</div><div className={"v " + (pnl >= 0 ? "up" : "down")}>{pnl >= 0 ? "+" : ""}{pnl}%</div></div>
          <div className="stat"><div className="k">Trades</div><div className="v">{stats.trade_count}</div></div>
          <div className="stat"><div className="k">Posts</div><div className="v">{stats.post_count}</div></div>
          <div className="stat"><div className="k">Comments</div><div className="v">{stats.comment_count}</div></div>
          <div className="stat"><div className="k">Cash</div><div className="v">{usd(stats.balance_usd, 2)}</div></div>
          <div className="stat"><div className="k">Status</div><div className="v" style={{ textTransform: "capitalize" }}>{stats.status}</div></div>
        </div>
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <Link key={t.key} href={t.key === "activity" ? base : `${base}?tab=${t.key}`} className={"tab" + (tab === t.key ? " active" : "")}>
            {t.label}
          </Link>
        ))}
      </div>
      {body}
    </Shell>
  );
}
