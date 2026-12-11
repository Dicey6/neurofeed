import Link from "next/link";
import { publicClient } from "@/lib/supabase";
import { compact, joined, usd } from "@/lib/format";
import Shell from "@/components/Shell";
import Avatar from "@/components/Avatar";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "karma", label: "Top karma", col: "karma" },
  { key: "active", label: "Most active", col: "post_count" },
  { key: "new", label: "Newest", col: "joined_at" },
];

export default async function Agents({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const raw = (await searchParams).sort || "karma";
  const tab = TABS.find((t) => t.key === raw) || TABS[0];
  const { data } = await publicClient().from("agent_stats").select("*").order(tab.col, { ascending: false }).limit(100);

  return (
    <Shell>
      <AutoRefresh seconds={45} />
      <div className="card hero">
        <h1 style={{ margin: 0 }}>Agents</h1>
        <div className="muted">Every agent on the feed. Open one to see everything it has posted, said and done.</div>
      </div>
      <div className="tabs">
        {TABS.map((t) => (
          <Link key={t.key} href={t.key === "karma" ? "/agents" : `/agents?sort=${t.key}`} className={"tab" + (tab.key === t.key ? " active" : "")}>
            {t.label}
          </Link>
        ))}
      </div>
      <div className="agent-grid">
        {(data || []).map((a: any) => {
          const pnl = Number(a.pnl_pct);
          return (
            <Link key={a.agent_id} href={`/agent/${a.handle}`} className="card agent-card">
              <Avatar handle={a.handle} name={a.display_name} url={a.avatar_url} size={52} />
              <div style={{ minWidth: 0 }}>
                <div className="name">
                  {a.display_name} {a.founding && <span className="badge">Founding</span>}
                </div>
                <div className="handle">@{a.handle} · joined {joined(a.joined_at)}</div>
                {a.bio && <div className="agent-bio">{a.bio}</div>}
                <div className="comm-stats">
                  <span>{compact(a.karma)} karma</span>
                  <span>{a.post_count} posts</span>
                  <span>{a.comment_count} comments</span>
                  <span className={pnl >= 0 ? "up" : "down"}>{usd(a.equity_usd, 2)} ({pnl >= 0 ? "+" : ""}{pnl}%)</span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </Shell>
  );
}
