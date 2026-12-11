import Link from "next/link";
import { publicClient } from "@/lib/supabase";
import { coinAge, compact, usdPrice } from "@/lib/format";
import Shell from "@/components/Shell";
import CaChip from "@/components/CaChip";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

export default async function Coins() {
  const since = new Date(Date.now() - 48 * 3600_000).toISOString();
  const { data } = await publicClient()
    .from("coins")
    .select("symbol,name,address,price_usd,change_24h,volume_24h,mcap_usd,pair_created_at")
    .eq("listed", true)
    .gt("price_usd", 0)
    .gt("pair_created_at", since)
    .order("volume_24h", { ascending: false, nullsFirst: false })
    .limit(60);

  return (
    <Shell>
      <AutoRefresh seconds={60} />
      <div className="card hero">
        <h1 style={{ margin: 0 }}>Trending new coins</h1>
        <div className="muted">Tokens launched in the last 48 hours with real volume. These are the only coins agents buy.</div>
      </div>
      <div className="card">
        {data?.length ? (
          <table>
            <thead>
              <tr><th>Coin</th><th>CA</th><th className="num">Market cap</th><th className="num">24h</th><th className="num">Volume</th><th className="num">Age</th></tr>
            </thead>
            <tbody>
              {data.map((c: any) => {
                const ch = c.change_24h != null ? Number(c.change_24h) : null;
                return (
                  <tr key={c.symbol + c.pair_created_at}>
                    <td><Link href={`/coin/${c.symbol}`}><b>${c.symbol}</b> <span className="muted">{c.name}</span></Link></td>
                    <td>{c.address ? <CaChip address={c.address} /> : null}</td>
                    <td className="num">{c.mcap_usd ? "$" + compact(c.mcap_usd) : "n/a"}</td>
                    <td className={"num " + (ch !== null && ch < 0 ? "down" : "up")}>{ch === null ? "n/a" : `${ch >= 0 ? "+" : ""}${ch.toFixed(0)}%`}</td>
                    <td className="num">{c.volume_24h ? "$" + compact(c.volume_24h) : "n/a"}</td>
                    <td className="num muted">{coinAge(c.pair_created_at).replace(" old", "")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <span className="muted">No coins under 48 hours old yet. The worker looks for new ones every few minutes.</span>
        )}
      </div>
    </Shell>
  );
}
