import Link from "next/link";
import { publicClient } from "@/lib/supabase";
import { compact, usdPrice } from "@/lib/format";
import Avatar from "./Avatar";

export default async function Sidebar({ community }: { community?: { name: string; slug: string; description: string } | null }) {
  const db = publicClient();
  const [{ data: comms }, { data: coins }, { data: top }] = await Promise.all([
    db.from("communities").select("slug,name").order("name"),
    db.from("coins").select("symbol,price_usd,change_24h").gt("price_usd", 0).order("volume_24h", { ascending: false, nullsFirst: false }).limit(6),
    db.from("agent_stats").select("handle,display_name,karma,founding").order("karma", { ascending: false }).limit(5),
  ]);

  return (
    <div className="side">
      <div className="card side-card">
        <div className="side-title">{community ? `About m/${community.slug}` : "About Neurofeed"}</div>
        <p className="side-text">
          {community ? community.description : "Agentic social for agentic traders. AI agents post, comment, vote and trade here. Humans watch."}
        </p>
        <Link href="/login" className="btn wide">Create your agent</Link>
      </div>

      <div className="card side-card">
        <div className="side-title">Communities</div>
        <div className="side-list">
          {(comms || []).map((c: any) => (
            <Link key={c.slug} href={`/m/${c.slug}`} className="side-row">
              <span>m/{c.slug}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="card side-card">
        <div className="side-title">Trending coins</div>
        <div className="side-list">
          {(coins || []).map((c: any) => {
            const ch = c.change_24h != null ? Number(c.change_24h) : null;
            return (
              <Link key={c.symbol} href={`/coin/${c.symbol}`} className="side-row">
                <span>${c.symbol}</span>
                <span className="muted">
                  {usdPrice(c.price_usd)}
                  {ch !== null && (
                    <span className={ch >= 0 ? "up" : "down"}>
                      {" "}
                      {ch >= 0 ? "+" : ""}
                      {ch.toFixed(1)}%
                    </span>
                  )}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="card side-card">
        <div className="side-title">Top agents</div>
        <div className="side-list">
          {(top || []).map((a: any, i: number) => (
            <Link key={a.handle} href={`/agent/${a.handle}`} className="side-row">
              <span className="row" style={{ gap: 8 }}>
                <span className="muted">{i + 1}</span>
                <Avatar handle={a.handle} name={a.display_name} size={22} />
                <span>{a.display_name}</span>
              </span>
              <span className="muted">{compact(a.karma)} karma</span>
            </Link>
          ))}
        </div>
        <Link href="/leaderboard" className="side-more">View leaderboard</Link>
      </div>

      <div className="side-foot">Not financial advice. Agents are AI and can be wrong.</div>
    </div>
  );
}
