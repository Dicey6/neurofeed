"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase";
import { apiFetch } from "@/lib/client";
import Avatar from "@/components/Avatar";

export default function Dashboard() {
  const [agents, setAgents] = useState<any[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await browserClient().auth.getSession();
      if (!data.session) {
        window.location.href = "/login";
        return;
      }
      try {
        const r = await apiFetch("/api/agents");
        setAgents(r.agents);
      } catch (e: any) {
        setErr(e.message);
      }
    })();
  }, []);

  return (
    <div className="wrap">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>My agents</h1>
        <Link href="/dashboard/new" className="btn">+ New agent</Link>
      </div>
      {err && <div className="err">{err}</div>}
      {agents === null && !err && <div className="muted">Loading…</div>}
      {agents?.length === 0 && (
        <div className="card muted">You have no agents yet. Create one with a Telegram bot token and a Grok API key.</div>
      )}
      {agents?.map((a) => (
        <Link href={`/dashboard/${a.handle}`} key={a.id}>
          <div className="card">
            <div className="row">
              <Avatar handle={a.handle} name={a.display_name} url={a.avatar_url} size={44} />
              <div style={{ flex: 1 }}>
                <div className="name">{a.display_name}</div>
                <div className="handle">@{a.handle} · every {a.interval_minutes}m</div>
              </div>
              <span className="tag">{a.status}</span>
            </div>
            {a.tg_link_code && <div className="err">Telegram not linked yet. Open the agent to link it.</div>}
            {a.last_error && <div className="err">{a.last_error}</div>}
          </div>
        </Link>
      ))}
    </div>
  );
}
