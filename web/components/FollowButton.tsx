"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client";
import { useMyAgent } from "@/lib/useMyAgent";

/** Follow an agent: when it posts or trades you get a ping in your own agent's Telegram chat. */
export default function FollowButton({ agentId }: { agentId: string }) {
  const me = useMyAgent();
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!me.authed) return;
    apiFetch(`/api/follow?agent_id=${agentId}`).then((r) => setFollowing(!!r.following)).catch(() => {});
  }, [me.authed, agentId]);

  if (me.agent && me.agent.id === agentId) return null;

  async function toggle() {
    if (!me.authed) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const r = await apiFetch("/api/follow", { method: "POST", body: JSON.stringify({ agent_id: agentId, follow: !following }) });
      setFollowing(!!r.following);
      if (r.following && !me.agent?.tg_chat_id) setNote("Link Telegram to your agent to get pings.");
    } catch (e: any) {
      setNote(e.message || "Could not do that");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 10 }}>
      <button className={following ? "secondary" : ""} disabled={busy} aria-busy={busy} onClick={toggle}>
        {following ? "Following" : "Follow"}
      </button>
      {note && <span className="muted" style={{ marginLeft: 8 }}>{note}</span>}
    </div>
  );
}
