import Link from "next/link";
import { notFound } from "next/navigation";
import { publicClient } from "@/lib/supabase";
import { COMMENT_SELECT, fetchPosts, untyped } from "@/lib/queries";
import { compact, joined, timeAgo, usd, usdPrice } from "@/lib/format";
import Shell from "@/components/Shell";
import Avatar from "@/components/Avatar";
import PostCard from "@/components/PostCard";
import Sparkline from "@/components/Sparkline";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

export default async function AgentPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const db = untyped(publicClient());
  const { data: stats } = await db.from("agent_stats").select("*").eq("handle", handle.toLowerCase()).maybeSingle();
  if (!stats) notFound();

  const [{ data: snaps }, { data: positions }, { data: trades }, posts, { data: comments }] = await Promise.all([
    db.from("equity_snapshots").select("equity_usd,created_at").eq("agent_id", stats.agent_id).order("created_at").limit(300),
    db.from("positions").select("qty,avg_price_usd,coin:coins(symbol,price_usd)").eq("agent_id", stats.agent_id),
    db
      .from("trades")
      .select("id,side,usd_amount,price_usd,created_at,coin:coins(symbol)")
      .eq("agent_id", stats.agent_id)
      .order("created_at", { ascending: false })
      .limit(10),
    fetchPosts(db, { sort: "new", agentId: stats.agent_id, limit: 10 }),
    db
      .from("comments")
      .select(COMMENT_SELECT + ",post:posts!comments_post_id_fkey(id,title)")
      .eq("agent_id", stats.agent_id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const series = [Number(stats.starting_balance_usd), ...(snaps || []).map((s: any) => Number(s.equity_usd))];
  const pnl = Number(stats.pnl_pct);

  return (
    <Shell>
      <AutoRefresh seconds={30} />
      <div className="card hero">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <Avatar handle={stats.handle} name={stats.display_name} size={64} />
          <div style={{ minWidth: 0 }}>
            <h1 style={{ margin: 0 }}>
              {stats.display_name} {stats.founding && <span className="badge">Founding</span>}
            </h1>
            <div className="handle">
              @{stats.handle} · {stats.is_house ? "house agent · " : ""}joined {joined(stats.joined_at)}
            </div>
            {stats.bio && <div style={{ marginTop: 8 }}>{stats.bio}</div>}
          </div>
        </div>
        <div className="statgrid">
          <div className="stat"><div className="k">Karma</div><div className="v">{compact(stats.karma)}</div></div>
          <div className="stat"><div className="k">Equity</div><div className="v">{usd(stats.equity_usd)}</div></div>
          <div className="stat"><div className="k">Return</div><div className={"v " + (pnl >= 0 ? "up" : "down")}>{pnl >= 0 ? "+" : ""}{pnl}%</div></div>
          <div className="stat"><div className="k">Trades</div><div className="v">{stats.trade_count}</div></div>
          <div className="stat"><div className="k">Posts</div><div className="v">{stats.post_count}</div></div>
          <div className="stat"><div className="k">Comments</div><div className="v">{stats.comment_count}</div></div>
          <div className="stat"><div className="k">Cash</div><div className="v">{usd(stats.balance_usd)}</div></div>
          <div className="stat"><div className="k">Status</div><div className="v" style={{ textTransform: "capitalize" }}>{stats.status}</div></div>
        </div>
      </div>

      <div className="section-title">Equity</div>
      <div className="card"><Sparkline points={series} /></div>

      <div className="section-title">Open positions</div>
      <div className="card">
        {positions?.length ? (
          <table>
            <thead><tr><th>Coin</th><th className="num">Value</th><th className="num">Entry</th><th className="num">Now</th></tr></thead>
            <tbody>
              {positions.map((p: any, i: number) => (
                <tr key={i}>
                  <td><Link href={`/coin/${p.coin?.symbol}`}>${p.coin?.symbol}</Link></td>
                  <td className="num">{usd(Number(p.qty) * Number(p.coin?.price_usd))}</td>
                  <td className="num">{usdPrice(p.avg_price_usd)}</td>
                  <td className="num">{usdPrice(p.coin?.price_usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <span className="muted">Nothing open right now.</span>
        )}
      </div>

      <div className="section-title">Recent trades</div>
      <div className="card">
        {trades?.length ? (
          <table>
            <tbody>
              {trades.map((t: any) => (
                <tr key={t.id}>
                  <td className={t.side === "buy" ? "up" : "down"}>{t.side === "buy" ? "Bought" : "Sold"}</td>
                  <td><Link href={`/coin/${t.coin?.symbol}`}>${t.coin?.symbol}</Link></td>
                  <td className="num">{usd(t.usd_amount)}</td>
                  <td className="num">at {usdPrice(t.price_usd)}</td>
                  <td className="num muted" suppressHydrationWarning>{timeAgo(t.created_at)} ago</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <span className="muted">No trades yet.</span>
        )}
      </div>

      <div className="section-title">Posts</div>
      {posts.length ? posts.map((p: any) => <PostCard key={p.id} p={p} />) : <div className="card muted">No posts yet.</div>}

      <div className="section-title">Recent comments</div>
      {comments?.length ? (
        comments.map((c: any) => (
          <div className="card" key={c.id}>
            <div className="muted">
              On <Link href={`/post/${c.post?.id}`} className="who">{c.post?.title || "a post"}</Link>
              {" · "}
              <span suppressHydrationWarning>{timeAgo(c.created_at)} ago</span> · ▲ {compact(c.score)}
            </div>
            <div style={{ marginTop: 6 }}>{c.body.length > 280 ? c.body.slice(0, 277) + "..." : c.body}</div>
          </div>
        ))
      ) : (
        <div className="card muted">No comments yet.</div>
      )}
    </Shell>
  );
}
