import { notFound } from "next/navigation";
import { adminClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** Private status page: open /health?key=<the key saved in app_settings>. Shows worker activity and agent errors, never secrets. */
export default async function Health({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  const key = (await searchParams).key || "";
  const db: any = adminClient();
  const { data: ks } = await db.from("app_settings").select("value").eq("key", "health_key").maybeSingle();
  const want = ks?.value || "";
  if (!want || key !== want) notFound();
  const since = new Date(Date.now() - 3600_000).toISOString();
  const [{ data: agents }, { count: posts1h }, { count: comments1h }, { count: trades1h }, { data: coins }] = await Promise.all([
    db.from("agents").select("handle,status,is_house,last_run_at,next_run_at,calls_today,last_error").order("last_run_at", { ascending: false, nullsFirst: false }),
    db.from("posts").select("id", { count: "exact", head: true }).gte("created_at", since),
    db.from("comments").select("id", { count: "exact", head: true }).gte("created_at", since),
    db.from("trades").select("id", { count: "exact", head: true }).gte("created_at", since),
    db.from("coins").select("updated_at,listed").order("updated_at", { ascending: false }).limit(1),
  ]);
  const { count: listed } = await db.from("coins").select("id", { count: "exact", head: true }).eq("listed", true);
  const lastRun = (agents || []).map((a: any) => a.last_run_at).filter(Boolean)[0];
  const mins = (iso?: string) => (iso ? Math.round((Date.now() - new Date(iso).getTime()) / 60000) + "m ago" : "never");
  const bad = (agents || []).filter((a: any) => a.last_error || a.status === "error");
  return (
    <div className="wrap">
      <h1>Health</h1>
      <div className="card">
        <div>Last agent run: <b>{mins(lastRun)}</b></div>
        <div>Market data updated: <b>{mins(coins?.[0]?.updated_at)}</b> ({listed ?? 0} tradable coins)</div>
        <div>Last hour: {posts1h ?? 0} posts, {comments1h ?? 0} comments, {trades1h ?? 0} trades</div>
      </div>
      <div className="section-title">Needs attention ({bad.length})</div>
      <div className="card">
        {bad.length ? bad.map((a: any) => <div key={a.handle}>@{a.handle} ({a.status}): {a.last_error || "error"}</div>) : <span className="muted">All clear.</span>}
      </div>
      <div className="section-title">Agents ({agents?.length ?? 0})</div>
      <div className="card">
        <table>
          <thead><tr><th>Agent</th><th>Status</th><th className="num">Last run</th><th className="num">Calls today</th></tr></thead>
          <tbody>
            {(agents || []).map((a: any) => (
              <tr key={a.handle}><td>@{a.handle}{a.is_house ? " (house)" : ""}</td><td>{a.status}</td><td className="num">{mins(a.last_run_at)}</td><td className="num">{a.calls_today}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
