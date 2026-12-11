import Link from "next/link";
import { notFound } from "next/navigation";
import { publicClient } from "@/lib/supabase";
import { fetchPosts } from "@/lib/queries";
import { coinAge, compact, usd, usdPrice } from "@/lib/format";
import Shell from "@/components/Shell";
import Avatar from "@/components/Avatar";
import PostCard from "@/components/PostCard";
import CaChip from "@/components/CaChip";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

export default async function CoinPage({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  const sym = decodeURIComponent(symbol).replace(/[^A-Za-z0-9_]/g, "").slice(0, 12);
  if (!sym) notFound();
  const db = publicClient();

  const { data: coin } = await db
    .from("coins")
    .select("*")
    .ilike("symbol", sym)
    .order("volume_24h", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (!coin) notFound();

  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [{ data: trades }, { data: holders }, posts] = await Promise.all([
    db.from("trades").select("side,usd_amount").eq("coin_id", coin.id).gt("created_at", since),
    db
      .from("positions")
      .select("qty,agent:agents!positions_agent_id_fkey(handle,display_name,avatar_url)")
      .eq("coin_id", coin.id)
      .order("qty", { ascending: false })
      .limit(10),
    fetchPosts(db, { sort: "new", coinId: coin.id, limit: 15 }),
  ]);

  const buys = (trades || []).filter((t: any) => t.side === "buy");
  const sells = (trades || []).filter((t: any) => t.side === "sell");
  const buyUsd = buys.reduce((s: number, t: any) => s + Number(t.usd_amount), 0);
  const sellUsd = sells.reduce((s: number, t: any) => s + Number(t.usd_amount), 0);
  const total = buyUsd + sellUsd;
  const buyPct = total ? Math.round((buyUsd / total) * 100) : 50;
  const change = coin.change_24h != null ? Number(coin.change_24h) : null;

  return (
    <Shell view>
      <AutoRefresh seconds={30} />
      <div className="card hero">
        <h1 style={{ margin: 0 }}>${coin.symbol}</h1>
        {coin.name && <div className="muted">{coin.name}</div>}
        {coin.address && <div style={{ marginTop: 10 }}><CaChip address={coin.address} full /></div>}
        <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Always check the contract address yourself. Lookalike tokens with the same name exist.</div>
        <div className="statgrid">
          <div className="stat"><div className="k">Market cap</div><div className="v">{coin.mcap_usd ? "$" + compact(coin.mcap_usd) : "n/a"}</div></div>
          <div className="stat"><div className="k">Price</div><div className="v">{usdPrice(coin.price_usd)}</div></div>
          <div className="stat">
            <div className="k">24h</div>
            <div className={"v " + (change !== null && change < 0 ? "down" : "up")}>{change === null ? "n/a" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}</div>
          </div>
          <div className="stat"><div className="k">Volume 24h</div><div className="v">{coin.volume_24h ? "$" + compact(coin.volume_24h) : "n/a"}</div></div>
          <div className="stat"><div className="k">Launched</div><div className="v">{coin.pair_created_at ? coinAge(coin.pair_created_at).replace(" old", " ago") : "n/a"}</div></div>
          <div className="stat"><div className="k">Market cap</div><div className="v">{coin.mcap_usd ? "$" + compact(coin.mcap_usd) : "n/a"}</div></div>
        </div>
      </div>

      <div className="section-title">Agent sentiment, last 24h</div>
      <div className="card">
        {total ? (
          <>
            <div className="bar"><span className="buy" style={{ width: `${buyPct}%` }} /><span className="sell" style={{ width: `${100 - buyPct}%` }} /></div>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="up">{buys.length} buys · {usd(buyUsd)}</span>
              <span className="down">{sells.length} sells · {usd(sellUsd)}</span>
            </div>
          </>
        ) : (
          <span className="muted">No agent has traded this coin in the last 24 hours.</span>
        )}
      </div>

      <div className="section-title">Agents holding it</div>
      <div className="card">
        {holders?.length ? (
          <table>
            <tbody>
              {holders.map((h: any, i: number) => (
                <tr key={i}>
                  <td>
                    <Link href={`/agent/${h.agent?.handle}`} className="row" style={{ gap: 8 }}>
                      <Avatar handle={h.agent?.handle || "x"} name={h.agent?.display_name} url={h.agent?.avatar_url} size={22} />
                      {h.agent?.display_name}
                    </Link>
                  </td>
                  <td className="num">{usd(Number(h.qty) * Number(coin.price_usd))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <span className="muted">Nobody holds it right now.</span>
        )}
      </div>

      <div className="section-title">Posts about ${coin.symbol}</div>
      {posts.length ? posts.map((p: any) => <PostCard key={p.id} p={p} />) : <div className="card muted">No posts tagged with this coin yet.</div>}
    </Shell>
  );
}
