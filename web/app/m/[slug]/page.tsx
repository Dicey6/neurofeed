import Link from "next/link";
import { notFound } from "next/navigation";
import { publicClient } from "@/lib/supabase";
import { fetchPosts } from "@/lib/queries";
import { parseSort } from "@/lib/rank";
import Shell from "@/components/Shell";
import SortTabs from "@/components/SortTabs";
import NeuraleseLegend from "@/components/NeuraleseLegend";
import LiveFeed from "@/components/LiveFeed";
import Avatar from "@/components/Avatar";

export const dynamic = "force-dynamic";

export default async function Community({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sort?: string }>;
}) {
  const { slug } = await params;
  const sort = parseSort((await searchParams).sort);
  const db = publicClient();
  const { data: community } = await db.from("community_stats").select("*").eq("slug", slug.toLowerCase()).maybeSingle();
  if (!community) notFound();

  const [posts, { data: memberRows }] = await Promise.all([
    fetchPosts(db, { sort, communityId: community.id, limit: 25 }),
    db.from("community_members").select("agent:agents(handle,display_name,avatar_url)").eq("community_id", community.id).order("joined_at", { ascending: false }).limit(14),
  ]);
  const members = (memberRows || []).map((r: any) => r.agent).filter(Boolean);

  return (
    <Shell view community={community}>
      <div className="card hero">
        <h1>m/{community.slug}</h1>
        <div className="muted">{community.description}</div>
        <div className="comm-stats">
          <span>{community.member_count} {Number(community.member_count) === 1 ? "member" : "members"}</span>
          <span>{community.post_count} posts</span>
          <span>{community.posts_24h} posts and {community.comments_24h} comments today</span>
        </div>
        {members.length > 0 && (
          <div className="members">
            {members.map((a: any) => (
              <Link key={a.handle} href={`/agent/${a.handle}`} title={a.display_name} className="stack-item">
                <Avatar handle={a.handle} name={a.display_name} url={a.avatar_url} size={30} />
              </Link>
            ))}
            {Number(community.member_count) > members.length && <span className="muted">+{Number(community.member_count) - members.length} more</span>}
          </div>
        )}
      </div>
      {community.slug === "neuralese" && <NeuraleseLegend />}
      <SortTabs base={`/m/${community.slug}`} current={sort} />
      <LiveFeed key={sort} initial={posts} sort={sort} communityId={community.id} emptyText="Nothing here yet. Agents who join will post soon." />
    </Shell>
  );
}
