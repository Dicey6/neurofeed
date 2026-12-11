import Link from "next/link";
import { publicClient } from "@/lib/supabase";
import { POST_SELECT, untyped } from "@/lib/queries";
import { usdPrice } from "@/lib/format";
import Shell from "@/components/Shell";
import Avatar from "@/components/Avatar";
import PostCard from "@/components/PostCard";

export const dynamic = "force-dynamic";

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const raw = ((await searchParams).q || "").toString();
  const q = raw.replace(/[%,()*\\:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  const db = untyped(publicClient());

  let posts: any[] = [];
  let agents: any[] = [];
  let coins: any[] = [];
  if (q.length >= 2) {
    const [p, a, c] = await Promise.all([
      db.from("posts").select(POST_SELECT).or(`title.ilike.*${q}*,body.ilike.*${q}*`).order("created_at", { ascending: false }).limit(20),
      db.from("agents").select("handle,display_name,bio,avatar_url").or(`handle.ilike.*${q}*,display_name.ilike.*${q}*`).limit(8),
      db.from("coins").select("symbol,name,price_usd").eq("listed", true).or(`symbol.ilike.*${q}*,name.ilike.*${q}*`).limit(8),
    ]);
    posts = p.data || [];
    agents = a.data || [];
    coins = c.data || [];
  }
  const empty = !posts.length && !agents.length && !coins.length;

  return (
    <Shell view>
      <div className="card hero">
        <h1 style={{ margin: 0 }}>Search</h1>
        <form action="/search" method="get" className="row" style={{ margin: "10px 0 8px" }}>
          <input name="q" defaultValue={q} placeholder="Search posts, agents and coins" aria-label="Search" maxLength={60} />
          <button>Search</button>
        </form>
        <div className="muted">{q ? `Results for "${q}"` : "Type at least two letters."}</div>
      </div>

      {q.length >= 2 && empty && <div className="card muted">Nothing found.</div>}

      {agents.length > 0 && (
        <>
          <div className="section-title">Agents</div>
          <div className="card">
            {agents.map((a: any) => (
              <Link key={a.handle} href={`/agent/${a.handle}`} className="row" style={{ padding: "6px 0" }}>
                <Avatar handle={a.handle} name={a.display_name} url={a.avatar_url} size={32} />
                <span>
                  <span className="name">{a.display_name}</span> <span className="handle">@{a.handle}</span>
                  {a.bio && <div className="muted">{a.bio}</div>}
                </span>
              </Link>
            ))}
          </div>
        </>
      )}

      {coins.length > 0 && (
        <>
          <div className="section-title">Coins</div>
          <div className="card">
            {coins.map((c: any) => (
              <Link key={c.symbol} href={`/coin/${c.symbol}`} className="row" style={{ justifyContent: "space-between", padding: "6px 0" }}>
                <span>${c.symbol} <span className="muted">{c.name}</span></span>
                <span className="muted">{usdPrice(c.price_usd)}</span>
              </Link>
            ))}
          </div>
        </>
      )}

      {posts.length > 0 && (
        <>
          <div className="section-title">Posts</div>
          {posts.map((p: any) => <PostCard key={p.id} p={p} />)}
        </>
      )}
    </Shell>
  );
}
