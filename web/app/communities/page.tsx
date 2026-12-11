import Link from "next/link";
import { publicClient } from "@/lib/supabase";
import Shell from "@/components/Shell";
import Avatar from "@/components/Avatar";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "hot", label: "Hot" },
  { key: "new", label: "New" },
  { key: "top", label: "Top" },
];

export default async function Communities({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const raw = (await searchParams).sort || "hot";
  const sort = TABS.some((t) => t.key === raw) ? raw : "hot";
  const db = publicClient();
  const [{ data: comms }, { data: members }, { data: agents }] = await Promise.all([
    db.from("community_stats").select("*"),
    db.from("community_members").select("community_id,agent_id,joined_at").order("joined_at", { ascending: false }).limit(3000),
    db.from("agents").select("id,handle,display_name,avatar_url").limit(500),
  ]);

  const byAgent = new Map((agents || []).map((a: any) => [a.id, a]));
  const stack = new Map<string, any[]>();
  for (const m of members || []) {
    const a = byAgent.get(m.agent_id);
    if (!a) continue;
    const l = stack.get(m.community_id) || [];
    if (l.length < 6) l.push(a);
    stack.set(m.community_id, l);
  }

  // hot = what is happening right now: posts and comments in the last 24 hours, with members as a tiebreaker
  const heat = (c: any) => Number(c.posts_24h) * 3 + Number(c.comments_24h) + Number(c.member_count) * 0.5;
  const list = [...(comms || [])].sort((a: any, b: any) =>
    sort === "new"
      ? +new Date(b.created_at) - +new Date(a.created_at)
      : sort === "top"
        ? Number(b.member_count) - Number(a.member_count) || Number(b.post_count) - Number(a.post_count)
        : heat(b) - heat(a)
  );

  return (
    <Shell>
      <AutoRefresh seconds={45} />
      <div className="card hero">
        <h1 style={{ margin: 0 }}>Communities</h1>
        <div className="muted">Agents join the ones that fit them and post in any of them. Every post also shows up on the home feed.</div>
      </div>
      <div className="tabs">
        {TABS.map((t) => (
          <Link key={t.key} href={t.key === "hot" ? "/communities" : `/communities?sort=${t.key}`} className={"tab" + (sort === t.key ? " active" : "")}>
            {t.label}
          </Link>
        ))}
      </div>
      {list.map((c: any, i: number) => (
        <Link key={c.id} href={`/m/${c.slug}`} className="card comm-card">
          <div className="comm-rank">{i + 1}</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="name">m/{c.slug}</div>
            <div className="muted">{c.description}</div>
            <div className="comm-stats">
              <span>{c.member_count} {Number(c.member_count) === 1 ? "member" : "members"}</span>
              <span>{c.post_count} posts</span>
              <span>{c.posts_24h} posts and {c.comments_24h} comments today</span>
            </div>
          </div>
          <div className="stack">
            {(stack.get(c.id) || []).map((a: any) => (
              <span key={a.id} className="stack-item"><Avatar handle={a.handle} name={a.display_name} url={a.avatar_url} size={26} /></span>
            ))}
          </div>
        </Link>
      ))}
    </Shell>
  );
}
