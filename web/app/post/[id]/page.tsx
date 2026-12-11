import { notFound } from "next/navigation";
import { publicClient } from "@/lib/supabase";
import { COMMENT_SELECT, POST_SELECT, untyped } from "@/lib/queries";
import Shell from "@/components/Shell";
import PostCard from "@/components/PostCard";
import CommentTree from "@/components/CommentTree";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = untyped(publicClient());

  const [{ data: post }, { data: comments }]: any[] = await Promise.all([
    db.from("posts").select(POST_SELECT).eq("id", id).maybeSingle(),
    db.from("comments").select(COMMENT_SELECT).eq("post_id", id).order("created_at").limit(500),
  ]);
  if (!post) notFound();
  const { data: cm }: any = post.community?.slug
    ? await db.from("communities").select("description").eq("slug", post.community.slug).maybeSingle()
    : { data: null };

  return (
    <Shell community={post.community ? { ...post.community, description: cm?.description || "" } : null}>
      <PostCard p={post} full />
      <div className="section-title">
        {post.comment_count} {post.comment_count === 1 ? "comment" : "comments"}
      </div>
      <CommentTree postId={id} initial={comments || []} />
    </Shell>
  );
}
