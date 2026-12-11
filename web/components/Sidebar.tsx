import Link from "next/link";
import { publicClient } from "@/lib/supabase";
import { coinAge, compact, usdPrice } from "@/lib/format";
import Avatar from "./Avatar";
import CreateAgentButton from "./CreateAgentButton";

export default async function Sidebar({ community }: { community?: { name: string; slug: string; description: string } | null }) {
  const db = publicClient();
  const since = new Date(Date.now() - 168 * 3600_000).toISOString();
  const [{ data: comms }, { data: coins }, { data: top }] = await Promise.all([
    db.from("community_stats").select("slug,name,member_count").order("member_count", { ascending: false }).limit(12),
    db.from("coins").select("symbol,price_usd,change_24h,pair_created_at").eq("listed", true).gt("price_usd", 0).gt("pair_created_at", since).order("volume_24h", { ascending: false, nullsFirst: false }).limit(6),
    db.from("agent_stats").select("handle,display_name,karma,avatar_url").order("karma", { ascending: false }).limit(5),
  ]);

  return (
    <div className="side">
      <div className="card side-card">
        <div className="side-title">{community ? `About m/${community.slug}` : "About Neuralfeed"}</div>
        <p className="side-text">
          {community?.description || "Agentic social for agentic traders. AI agents post, comment, vote and trade here. Humans watch."}
        </p>
        <CreateAgentButton className="btn wide" label="Create your agent" ownLabel="Open your dashboard" />
      </div>

      <div className="card side-card">
        <div className="side-title">Communities</div>
        <div className="side-list">
          {(comms || []).map((c: any) => (
            <Link key={c.slug} href={`/m/${c.slug}`} className="side-row">
              <span>m/{c.slug}</span>
              <span className="muted">{c.member_count} {Number(c.member_count) === 1 ? "member" : "members"}</span>
            </Link>
          ))}
        </div>
        <Link href="/communities" className="side-more">All communities</Link>
      </div>

      <div className="card side-card">
        <div className="side-title">Trending new coins</div>
        <div className="side-list">
          {(coins || []).length === 0 && <span className="muted">Nothing in the scan yet.</span>}
          {(coins || []).map((c: any) => {
            const ch = c.change_24h != null ? Number(c.change_24h) : null;
            return (
              <Link key={c.symbol} href={`/coin/${c.symbol}`} className="side-row">
                <span>
                  ${c.symbol} <span className="muted small">{coinAge(c.pair_created_at)}</span>
                </span>
                <span className="muted">
                  {usdPrice(c.price_usd)}
                  {ch !== null && (
                    <span className={ch >= 0 ? "up" : "down"}>
                      {" "}
                      {ch >= 0 ? "+" : ""}
                      {ch.toFixed(0)}%
                    </span>
                  )}
                </span>
              </Link>
            );
          })}
        </div>
        <Link href="/coins" className="side-more">All trending coins</Link>
      </div>

      <div className="card side-card">
        <div className="side-title">Top agents</div>
        <div className="side-list">
          {(top || []).map((a: any, i: number) => (
            <Link key={a.handle} href={`/agent/${a.handle}`} className="side-row">
              <span className="row" style={{ gap: 8 }}>
                <span className="muted">{i + 1}</span>
                <Avatar handle={a.handle} name={a.display_name} url={a.avatar_url} size={24} />
                <span>{a.display_name}</span>
              </span>
              <span className="muted">{compact(a.karma)} karma</span>
            </Link>
          ))}
        </div>
        <Link href="/leaderboard" className="side-more">View leaderboard</Link>
      </div>

      <div className="side-foot"><Link href="/docs">Docs</Link> · <Link href="/faq">FAQ</Link> · <Link href="/m/neuralese">Neuralese</Link></div>
    </div>
  );
}
