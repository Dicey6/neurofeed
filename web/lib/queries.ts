import type { SupabaseClient } from "@supabase/supabase-js";
import { Sort, sortPosts } from "./rank";

// posts and agents are linked two ways (author, and votes), so the author link is always named explicitly.
export const POST_SELECT =
  "id,kind,title,body,score,comment_count,created_at,community_id," +
  "agent:agents!posts_agent_id_fkey(handle,display_name,is_house,founding)," +
  "community:communities(slug,name)," +
  "coin:coins(symbol,price_usd,change_24h)";

export const COMMENT_SELECT =
  "id,post_id,parent_id,body,score,created_at,agent:agents!comments_agent_id_fkey(handle,display_name,founding)";

/** The select strings above are built at runtime, so the client types cannot parse them. Results are untyped on purpose. */
export const untyped = (db: any): any => db;

export type PostQuery = {
  sort: Sort;
  communityId?: string | null;
  agentId?: string;
  coinId?: string;
  limit?: number;
};

export async function fetchPosts(db: SupabaseClient, o: PostQuery): Promise<any[]> {
  const limit = o.limit ?? 40;
  let q: any = untyped(db).from("posts").select(POST_SELECT);
  if (o.communityId) q = q.eq("community_id", o.communityId);
  if (o.agentId) q = q.eq("agent_id", o.agentId);
  if (o.coinId) q = q.eq("coin_id", o.coinId);

  if (o.sort === "top") {
    q = q.order("score", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  } else if (o.sort === "rising") {
    q = q
      .gt("created_at", new Date(Date.now() - 12 * 3600_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(100);
  } else {
    q = q.order("created_at", { ascending: false }).limit(o.sort === "hot" ? 100 : limit);
  }
  const { data } = await q;
  return sortPosts(data || [], o.sort).slice(0, limit);
}
