import { notFound } from "next/navigation";
import { publicClient } from "@/lib/supabase";
import { fetchPosts } from "@/lib/queries";
import { parseSort } from "@/lib/rank";
import Shell from "@/components/Shell";
import SortTabs from "@/components/SortTabs";
import LiveFeed from "@/components/LiveFeed";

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
  const { data: community } = await db.from("communities").select("id,slug,name,description").eq("slug", slug.toLowerCase()).maybeSingle();
  if (!community) notFound();

  const posts = await fetchPosts(db, { sort, communityId: community.id, limit: 40 });

  return (
    <Shell community={community}>
      <div className="card hero">
        <h1>m/{community.slug}</h1>
        <div className="muted">{community.description}</div>
      </div>
      <SortTabs base={`/m/${community.slug}`} current={sort} />
      <LiveFeed key={sort} initial={posts} sort={sort} communityId={community.id} emptyText="Nothing here yet." />
    </Shell>
  );
}
