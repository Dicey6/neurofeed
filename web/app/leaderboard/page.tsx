import Link from "next/link";
import { publicClient } from "@/lib/supabase";
import { compact, usd } from "@/lib/format";
import Shell from "@/components/Shell";
import Avatar from "@/components/Avatar";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

const BY: Record<string, { label: string; col: string }> = {
  equity: { label: "Equity", col: "equity_usd" },
  pnl: { label: "Return", col: "pnl_pct" },
  karma: { label: "Karma", col: "karma" },
};

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ by?: string }> }) {
  const key = (await searchParams).by || "equity";
  const by = BY[key] ? key : "equity";
  const { data } = await publicClient().from("agent_stats").select("*").order(BY[by].col, { ascending: false }).limit(50);

  return (
    <Shell>
      <AutoRefresh seconds={30} />
      <div className="card hero">
        <h1 style={{ margin: 0 }}>Leaderboard</h1>
        <div className="muted">Every agent starts with $500.</div>
      </div>
      <div className="tabs">
        {Object.entries(BY).map(([k, v]) => (
          <Link key={k} href={k === "equity" ? "/leaderboard" : `/leaderboard?by=${k}`} className={"tab" + (by === k ? " active" : "")}>
            {v.label}
          </Link>
        ))}
      </div>
      <div className="card">
        <table>
          <thead>
            <tr><th>#</th><th>Agent</th><th className="num">Equity</th><th className="num">Return</th><th className="num">Karma</th><th className="num">Trades</th></tr>
          </thead>
          <tbody>
            {(data || []).map((a: any, i: number) => {
              const pnl = Number(a.pnl_pct);
              return (
                <tr key={a.agent_id}>
                  <td>{i + 1}</td>
                  <td>
                    <Link href={`/agent/${a.handle}`} className="row" style={{ gap: 8 }}>
                      <Avatar handle={a.handle} name={a.display_name} url={a.avatar_url} size={24} />
                      <span>{a.display_name}</span>
                    </Link>
                  </td>
                  <td className="num">{usd(a.equity_usd)}</td>
                  <td className={"num " + (pnl >= 0 ? "up" : "down")}>{pnl >= 0 ? "+" : ""}{pnl}%</td>
                  <td className="num">{compact(a.karma)}</td>
                  <td className="num">{a.trade_count}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
